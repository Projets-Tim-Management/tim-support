import { NextResponse } from "next/server";
import type { Payload } from "payload";

import { hasAdminRole } from "@/core/access";
import { idOf } from "@/core/lib/relations";
import { payloadClient } from "@/core/payload-client";
import { clientStatusMeta } from "@/modules/partner/lib/clientStatus";
import { PROFILS } from "@/modules/partner/lib/pricing";
import {
  companyDomain,
  exactProfile,
  normalizeName,
  planImport,
  topDomain,
  type CompanyChoice,
  type ExistingContact,
  type ImportRow,
  type PlannedAction,
  type ProfileChoice,
} from "@/modules/partner/lib/tim-users-import";

/**
 * L'import des utilisateurs TIM (voir lib/tim-users-import.ts), réservé aux admins.
 *
 * GET                                           → le dernier import ;
 * POST { action: "analyse", rows }              → les entreprises et les profils du
 *        fichier, avec le choix mémorisé (ou évident) de chacun, et les fiches ;
 * POST { action: "plan", rows, companies, profiles, skipTimAccounts }
 *                                               → ce que l'import ferait, sans rien écrire ;
 * POST { action: "apply", … , from, to, last }  → écrit les lignes [from, to[ du plan,
 *        et mémorise les choix. L'écran envoie le fichier ENTIER à chaque lot : le
 *        plan est toujours calculé sur tout le fichier, comme l'aperçu — un lot
 *        ne décide jamais seul (deux lignes de la même personne dans deux lots).
 *
 * Le fichier est lu dans le navigateur : seules les lignes arrivent ici.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const GLOBAL = "tim-users-import" as const;
const MAX_ROWS = 5000;

type Body = {
  action?: string;
  rows?: ImportRow[];
  companies?: Record<string, CompanyChoice>;
  profiles?: Record<string, ProfileChoice>;
  skipTimAccounts?: boolean;
  /** Apply : la tranche du plan à écrire. */
  from?: number;
  to?: number;
  last?: boolean;
  summary?: string;
};

const cleanRows = (rows: unknown): ImportRow[] =>
  (Array.isArray(rows) ? rows : []).flatMap((r) => {
    const x = r as Partial<ImportRow>;
    const timId = Number(x?.timId);
    if (!Number.isInteger(timId) || timId <= 0 || typeof x.company !== "string" || !x.company.trim()) return [];
    const str = (v: unknown, n = 200) => (typeof v === "string" ? v.trim().slice(0, n) : "");
    return [{ timId, email: str(x.email, 160).toLowerCase(), firstName: str(x.firstName), lastName: str(x.lastName), company: str(x.company), profile: str(x.profile), active: x.active !== false }];
  });

async function loadClients(payload: Payload) {
  const r = await payload.find({ collection: "partner-clients", limit: 5000, pagination: false, depth: 0, overrideAccess: true, select: { companyName: true, clientStatus: true, email: true } });
  return r.docs.map((c) => ({ id: String(c.id), name: c.companyName ?? `Fiche ${c.id}`, status: c.clientStatus ?? null, email: (c as { email?: string | null }).email ?? null }));
}

async function loadContacts(payload: Payload): Promise<ExistingContact[]> {
  const r = await payload.find({
    collection: "client-contacts",
    limit: 20000,
    pagination: false,
    depth: 0,
    overrideAccess: true,
    select: { client: true, email: true, timUserId: true, firstName: true, lastName: true, licenceProfile: true, timInactive: true },
  });
  return r.docs.flatMap((c) => {
    const client = idOf(c.client);
    if (client == null) return [];
    return [{ id: String(c.id), client: String(client), email: c.email?.toLowerCase() ?? null, timUserId: c.timUserId ?? null, firstName: c.firstName ?? null, lastName: c.lastName ?? null, licenceProfile: c.licenceProfile ?? null, timInactive: c.timInactive === true }];
  });
}

async function memory(payload: Payload) {
  const g = (await payload.findGlobal({ slug: GLOBAL, overrideAccess: true }).catch(() => null)) as { companyMap?: unknown; profileMap?: unknown; lastImportAt?: string | null; lastSummary?: string | null } | null;
  const asMap = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string>) : {});
  return { companyMap: asMap(g?.companyMap), profileMap: asMap(g?.profileMap), lastImportAt: g?.lastImportAt ?? null, lastSummary: g?.lastSummary ?? null };
}

/** GET → le dernier import (date et résumé), pour la page avant tout fichier. */
export async function GET(req: Request) {
  const payload = await payloadClient();
  const { user } = await payload.auth({ headers: req.headers });
  if (!user || !hasAdminRole(user)) return NextResponse.json({ error: "Réservé aux administrateurs." }, { status: 403 });
  const { lastImportAt, lastSummary } = await memory(payload);
  return NextResponse.json({ lastImportAt, lastSummary });
}

export async function POST(req: Request) {
  const payload = await payloadClient();
  const { user } = await payload.auth({ headers: req.headers });
  if (!user || !hasAdminRole(user)) return NextResponse.json({ error: "Réservé aux administrateurs." }, { status: 403 });

  const body = ((await req.json().catch(() => null)) ?? {}) as Body;
  if (Array.isArray(body.rows) && body.rows.length > MAX_ROWS) {
    return NextResponse.json({ error: `${MAX_ROWS} utilisateurs au plus par fichier : découpez-le.` }, { status: 413 });
  }
  const rows = cleanRows(body.rows);
  if (!rows.length) return NextResponse.json({ error: "Aucune ligne exploitable dans le fichier." }, { status: 400 });

  if (body.action === "analyse") {
    const [clients, contacts, mem] = await Promise.all([loadClients(payload), loadContacts(payload), memory(payload)]);
    const ids = new Set(clients.map((c) => c.id));
    const byName = new Map(clients.map((c) => [normalizeName(c.name), c.id]));
    // Le domaine e-mail d'une fiche (son adresse, celles de ses contacts) : une piste, jamais un choix fait à votre place.
    const byDomain = new Map<string, string>();
    for (const c of clients) {
      const d = c.email ? companyDomain(c.email) : null;
      if (d) byDomain.set(d, c.id);
    }
    for (const c of contacts) {
      const d = c.email ? companyDomain(c.email) : null;
      if (d && !byDomain.has(d)) byDomain.set(d, c.client);
    }

    const groups = new Map<string, ImportRow[]>();
    for (const r of rows) {
      const list = groups.get(r.company);
      if (list) list.push(r);
      else groups.set(r.company, [r]);
    }
    const companies = [...groups.entries()]
      .map(([name, list]) => {
        const remembered = mem.companyMap[name];
        const choice = remembered === "ignore" || (remembered && ids.has(remembered)) ? remembered : (byName.get(normalizeName(name)) ?? null);
        const top = topDomain(list.map((r) => r.email));
        const hint = top ? byDomain.get(top) : undefined;
        return {
          name,
          users: list.length,
          active: list.filter((r) => r.active).length,
          choice,
          remembered: Boolean(remembered),
          hint: hint && hint !== choice ? { id: hint, domain: top } : null,
        };
      })
      .sort((a, b) => Number(a.choice != null) - Number(b.choice != null) || a.name.localeCompare(b.name, "fr"));

    const pgroups = new Map<string, number>();
    for (const r of rows) pgroups.set(r.profile, (pgroups.get(r.profile) ?? 0) + 1);
    const profiles = [...pgroups.entries()]
      .map(([name, users]) => ({ name, users, choice: mem.profileMap[name] ?? exactProfile(name), remembered: Boolean(mem.profileMap[name]) }))
      .sort((a, b) => Number(a.choice != null) - Number(b.choice != null) || b.users - a.users);

    return NextResponse.json({
      companies,
      profiles,
      clients: clients.map(({ id, name, status }) => ({ id, name, status: clientStatusMeta(status)?.label ?? status ?? "" })).sort((a, b) => a.name.localeCompare(b.name, "fr")),
      supportProfiles: PROFILS.map(({ key, label }) => ({ key, label })),
      lastImportAt: mem.lastImportAt,
      lastSummary: mem.lastSummary,
    });
  }

  const companies = body.companies ?? {};
  const profiles = body.profiles ?? {};
  const contacts = await loadContacts(payload);
  const plan = planImport(rows, companies, profiles, contacts, { skipTimAccounts: body.skipTimAccounts !== false });

  if (body.action === "plan") return NextResponse.json(summarize(plan));

  if (body.action === "apply") {
    /** Une ligne écrite : créée, mise à jour, ou l'erreur à afficher. */
    const write = async (a: PlannedAction): Promise<"created" | "updated" | string | null> => {
      try {
        if (a.kind === "create") {
          await payload.create({
            collection: "client-contacts",
            data: {
              client: Number(a.client),
              firstName: a.row.firstName || undefined,
              lastName: a.row.lastName || undefined,
              email: a.row.email || undefined,
              licenceProfile: a.profile ?? undefined,
              role: a.row.profile || undefined,
              timUserId: a.row.timId,
              timInactive: !a.row.active,
            } as never,
            overrideAccess: true,
          });
          return "created";
        }
        if (a.kind === "update") {
          await payload.update({ collection: "client-contacts", id: a.contactId, data: a.changes as never, overrideAccess: true });
          return "updated";
        }
        return null;
      } catch (e) {
        return `${a.row.firstName} ${a.row.lastName} (${a.row.email || a.row.timId}) : ${(e as Error).message}`.slice(0, 300);
      }
    };
    // Cinq écritures à la fois : un lot de cent tient en quelques secondes, sans saturer la base.
    const outcomes: (string | null)[] = [];
    const from = Math.max(0, Number(body.from) || 0);
    const to = Math.min(plan.length, Number.isFinite(Number(body.to)) ? Number(body.to) : plan.length);
    const todo = plan.slice(from, to).filter((a) => a.kind === "create" || a.kind === "update");
    for (let i = 0; i < todo.length; i += 5) outcomes.push(...(await Promise.all(todo.slice(i, i + 5).map(write))));
    const created = outcomes.filter((o) => o === "created").length;
    const updated = outcomes.filter((o) => o === "updated").length;
    const errors = outcomes.filter((o): o is string => o !== null && o !== "created" && o !== "updated");
    // Les choix sont mémorisés à chaque lot : un import interrompu les garde.
    await payload
      .updateGlobal({
        slug: GLOBAL,
        data: { companyMap: companies, profileMap: profiles, ...(body.last ? { lastImportAt: new Date().toISOString(), lastSummary: String(body.summary ?? "").slice(0, 500) } : {}) } as never,
        overrideAccess: true,
      })
      .catch((e) => payload.logger.warn(`[import TIM] choix non mémorisés : ${e}`));
    return NextResponse.json({ created, updated, errors });
  }

  return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
}

/** L'aperçu : les comptes, par entreprise, et pourquoi des lignes sont écartées. */
function summarize(plan: PlannedAction[]) {
  const counts = { create: 0, update: 0, same: 0, skip: 0 };
  const reasons: Record<string, number> = {};
  const updates: { name: string; company: string; what: string }[] = [];
  const conflicts: { name: string; company: string }[] = [];
  for (const a of plan) {
    counts[a.kind] += 1;
    const name = `${a.row.firstName} ${a.row.lastName}`.trim() || a.row.email;
    if (a.kind === "skip") {
      reasons[a.reason] = (reasons[a.reason] ?? 0) + 1;
      if (a.reason === "Déjà sur une autre fiche") conflicts.push({ name, company: a.row.company });
    }
    if (a.kind === "update") updates.push({ name, company: a.row.company, what: a.what.join(", ") });
  }
  return { counts, reasons, updates: updates.slice(0, 200), conflicts: conflicts.slice(0, 100) };
}
