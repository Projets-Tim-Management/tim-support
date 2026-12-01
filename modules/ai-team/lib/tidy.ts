import { onSlot } from "@/core/lib/cron-guard";
import type { Payload } from "payload";

import { idOf } from "@/core/lib/relations";
import { clientIdOfUrl, plannedFr, plannedTasks, submissionIdOfUrl, type Planned } from "@/modules/ai-team/lib/planned";
import { KEPT_MARK } from "@/modules/ai-team/lib/requests";
import { teamOfKey } from "@/modules/ai-team/lib/veille-domains";

/**
 * LE MÉNAGE DES TÂCHES COMMERCIALES (25/11/2026) : une tâche d'agent ne disparaissait que cochée ou retirée à la main ;
 * personne ne la relisait face à la fiche. Le code retire donc, sans IA, ce que les faits ont rendu inutile :
 *  - la fiche a une tâche à venir (lib/planned) ;
 *  - l'affaire est perdue ou archivée ;
 *  - « répondre à un lead » : le lead a été traité (étape avancée, client déjà en place, fiche supprimée, essai local) ;
 *  - deux tâches sur la même fiche : seule la plus récente reste.
 * Chaque retrait dit pourquoi et se retrouve dans « Mes tâches › Retirées », d'où la direction peut le remettre ; une
 * tâche remise par elle n'est plus touchée.
 */
export const AUTO_MARK = "Retirée automatiquement : ";
const LEAD = /^🔴 Urgent — Répondre à /;
const ENDED: Record<string, string> = { perdue: "perdue", archive: "archivée" };

export type TidyRequest = { id: string; key: string; title: string; url: string | null; createdAt: string; answer: string | null };
export type TidyFacts = {
  planned: Map<string, Planned>;
  /** L'étape de chaque fiche lue ; absente : la fiche n'existe plus. */
  status: Map<string, string>;
  /** La fiche de chaque demande du site, et si elle vient d'un essai local. */
  submissions: Map<string, { client: string | null; local: boolean; created: boolean }>;
};

/** Pourquoi chaque tâche n'a plus lieu d'être (id → raison). Pure (testée). */
export function tidyReasons(requests: TidyRequest[], facts: TidyFacts): Map<string, string> {
  const out = new Map<string, string>();
  const live = requests.filter((r) => teamOfKey(r.key) === "com" && !String(r.answer ?? "").startsWith(KEPT_MARK));
  const clientOf = (r: TidyRequest) => {
    const sub = submissionIdOfUrl(r.url);
    return sub ? (facts.submissions.get(sub)?.client ?? null) : clientIdOfUrl(r.url);
  };
  for (const r of live) {
    const sub = submissionIdOfUrl(r.url);
    const s = sub ? facts.submissions.get(sub) : undefined;
    const client = clientOf(r);
    const lead = LEAD.test(r.title);
    const planned = client ? facts.planned.get(client) : undefined;
    const status = client ? facts.status.get(client) : undefined;
    if (planned) out.set(r.id, `vous avez déjà prévu ${plannedFr(planned)}.`);
    else if (s?.local) out.set(r.id, "c'était un essai du formulaire, pas un lead.");
    else if (sub && !s) out.set(r.id, "la demande du site n'existe plus.");
    else if (client && !status) out.set(r.id, "la fiche n'existe plus.");
    else if (sub && !client && s?.created) out.set(r.id, "l'opportunité de cette demande a été supprimée : elle a été traitée.");
    else if (status && ENDED[status]) out.set(r.id, `l'affaire est ${ENDED[status]}.`);
    else if (lead && status === "actif") out.set(r.id, "la demande vient d'un client en place, pas d'un nouveau lead.");
    else if (lead && status && status !== "nouvelle") out.set(r.id, "le lead a été traité : l'affaire a changé d'étape.");
  }
  // Deux tâches sur la même fiche : la plus récente reste.
  const byClient = new Map<string, TidyRequest[]>();
  for (const r of live) {
    const c = clientOf(r);
    if (c && !out.has(r.id)) byClient.set(c, [...(byClient.get(c) ?? []), r]);
  }
  for (const list of byClient.values()) {
    const [newest, ...older] = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    for (const r of older) out.set(r.id, `remplacée par « ${newest.title.replace(/^🔴 Urgent — /, "")} ».`);
  }
  return out;
}

type Raw = Record<string, unknown>;

/** Lit les tâches commerciales ouvertes, et retire celles qui n'ont plus lieu d'être. Rend le nombre retiré. */
export async function runTidy(payload: Payload, now = new Date()): Promise<number> {
  const common = { pagination: false, depth: 0, overrideAccess: true } as const;
  const open = (await payload.find({ collection: "ai-team-requests", where: { and: [{ status: { equals: "ouverte" } }, { url: { exists: true } }] }, ...common, depth: 1, select: { member: true, title: true, url: true, createdAt: true, answer: true } as never })).docs as unknown as Raw[];
  const requests: TidyRequest[] = open.map((r) => ({
    id: String(r.id),
    key: String((r.member as Raw | null)?.key ?? ""),
    title: String(r.title ?? ""),
    url: (r.url as string | null) ?? null,
    createdAt: String(r.createdAt ?? ""),
    answer: (r.answer as string | null) ?? null,
  }));
  const com = requests.filter((r) => teamOfKey(r.key) === "com");
  if (!com.length) return 0;
  const subs = com.flatMap((r) => submissionIdOfUrl(r.url) ?? []);
  const subDocs = subs.length ? ((await payload.find({ collection: "form-submissions", where: { id: { in: subs } }, ...common, select: { client: true, sourcePageUrl: true, processingStatus: true } as never })).docs as unknown as Raw[]) : [];
  const submissions: TidyFacts["submissions"] = new Map(subDocs.map((s) => [String(s.id), { client: s.client != null ? String(idOf(s.client)) : null, local: isLocalSource(s.sourcePageUrl), created: s.processingStatus === "opportunite" }]));
  const ids = [...new Set([...com.flatMap((r) => clientIdOfUrl(r.url) ?? []), ...[...submissions.values()].flatMap((s) => s.client ?? [])])];
  const [clients, planned] = await Promise.all([ids.length ? payload.find({ collection: "partner-clients", where: { id: { in: ids } }, ...common, draft: true, select: { clientStatus: true } as never }).then((r) => r.docs as unknown as Raw[]) : [], plannedTasks(payload, ids, now)]);
  const status = new Map(clients.map((c) => [String(c.id), String(c.clientStatus ?? "")]));
  const reasons = tidyReasons(com, { planned, status, submissions });
  let n = 0;
  for (const [id, why] of reasons) {
    await payload
      .update({ collection: "ai-team-requests", id, data: { status: "retiree", closedAt: now.toISOString(), answer: `${AUTO_MARK}${why}` } as never, overrideAccess: true })
      .then(() => (n += 1))
      .catch((e) => payload.logger.warn(`[équipe IA] ménage des tâches : ${e instanceof Error ? e.message : String(e)}`));
  }
  return n;
}

/** Une demande envoyée depuis le poste d'un développeur (essai du formulaire). Pure. */
export const isLocalSource = (url: unknown) => /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(String(url ?? ""));

/** Le ménage au réveil : toutes les dix minutes, sans IA ; ne prend jamais le réveil. */
export async function runTidyDue(payload: Payload, now = new Date()): Promise<{ status: "pas-encore"; message?: string }> {
  if (!onSlot(now, 10)) return { status: "pas-encore" };
  const n = await runTidy(payload, now);
  if (n) payload.logger.info(`[équipe IA] ménage : ${n} tâche(s) retirée(s).`);
  return { status: "pas-encore" };
}
