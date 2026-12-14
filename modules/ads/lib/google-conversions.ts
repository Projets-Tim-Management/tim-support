import { createHash } from "node:crypto";
import type { Payload } from "payload";

import { idOf } from "@/core/lib/relations";
import { QUALIFIED_STATUSES } from "@/modules/ads/lib/site-leads";
import { parseTransition } from "@/modules/analytics/lib/pipeline";
import { googleAccessToken } from "@/modules/analytics/lib/seo-google-auth";

/**
 * RENVOYER À GOOGLE ADS CE QUE DEVIENNENT SES LEADS (14/12/2026). Google ne voyait qu'une conversion par mois (l'envoi
 * de formulaire, par GA4) pour ~930 € dépensés ; le CRM, lui, sait quels clics sont devenus des démos et des clients.
 *
 *  - Deux étapes, deux actions de conversion « Importation de clics » dans Google Ads : le lead QUALIFIÉ (la fiche
 *    a atteint « Démo programmée » ou au-delà, même perdue ensuite : la démo a eu lieu) et le client SIGNÉ (« Actif »),
 *    avec le CA payé mensuel en valeur.
 *  - Rattachées au clic par le `gclid` de la demande du site (le site le garde même sans cookies, le temps de la
 *    visite). Sans `gclid`, rien ne part.
 *  - Datées du passage d'étape lu dans le journal de la fiche (« Étape : … → … »), jamais avant le clic, et au plus
 *    90 jours après (au-delà, Google refuse : la ligne le note).
 *  - Le consentement du visiteur part avec chaque conversion : accordé seulement s'il a accepté « Publicité » dans la
 *    bannière ; son e-mail (haché) n'est joint qu'avec cet accord.
 *  - Par la Data Manager API (`events:ingest`) : depuis le 15/06/2026, Google refuse les nouveaux imports par l'API
 *    Google Ads. Même compte de service que les lectures (portée `datamanager`).
 *  - Chaque étape envoyée, ou écartée (hors des 90 jours), est notée une fois (google-ads-conversions) et n'est jamais
 *    refaite. Un envoi refusé en bloc est repris événement par événement : une conversion invalide n'empêche pas les
 *    autres. Une conversion refusée par Google n'est PAS notée : elle repart au passage suivant, jusqu'à la fin des
 *    90 jours (Google refuse quelques heures les imports vers une action toute neuve ; la noter « écartée » l'aurait
 *    perdue — essai du 14/12/2026).
 *  - Seulement en production (la base est partagée avec le développement) ; `--valider` dans le script d'essai.
 */

export type GoogleStep = "qualified" | "won";
export const GOOGLE_CLICK_WINDOW_DAYS = 90;
const DAY = 86_400_000;
const ENDPOINT = "https://datamanager.googleapis.com/v1/events:ingest";

export type GoogleConvEnv = Record<string, string | undefined>;
export type GoogleConvConfig = { customerId: string; actions: Record<GoogleStep, string> };

/** La configuration, ou null s'il manque une variable. Pure. */
export function googleConvConfig(env: GoogleConvEnv): GoogleConvConfig | null {
  const customerId = (env.GOOGLE_ADS_CUSTOMER_ID ?? "").replace(/\D/g, "");
  const qualified = (env.GOOGLE_ADS_CONV_QUALIFIED_ID ?? "").replace(/\D/g, "");
  const won = (env.GOOGLE_ADS_CONV_WON_ID ?? "").replace(/\D/g, "");
  return customerId && qualified && won ? { customerId, actions: { qualified, won } } : null;
}

/** Les envois partent-ils d'ici ? Production seulement, ou essai délibéré. Pure. */
export const googleConvEnabled = (env: GoogleConvEnv): boolean => Boolean(googleConvConfig(env)) && (env.VERCEL_ENV === "production" || env.GOOGLE_ADS_CONV_OUTSIDE_PRODUCTION === "1");

/** L'e-mail tel que Google le hache : sans espaces, en minuscules, SHA-256 en hexadécimal. Pure. */
export const hashEmailForGoogle = (email?: string | null): string | null => {
  const e = (email ?? "").trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? createHash("sha256").update(e).digest("hex") : null;
};

/**
 * Quand la fiche a franchi l'étape : le premier passage vers un statut de l'étape (journal), sinon sa création si elle
 * y est née, sinon null (pas encore franchie, ou franchie sans trace). Pure.
 */
export function reachedAt(step: GoogleStep, transitions: { at: number; to: string }[], createdAt: number, currentStatus: string): number | null {
  const targets: readonly string[] = step === "qualified" ? QUALIFIED_STATUSES : ["actif"];
  const first = [...transitions].sort((a, b) => a.at - b.at).find((t) => targets.includes(t.to));
  if (first) return first.at;
  // Pas de passage noté : née dans l'étape (créée directement « Démo programmée », ou fiche importée).
  if (!transitions.length && targets.includes(currentStatus)) return createdAt;
  // Franchie sans trace datée (journal incomplet) : la date n'est pas inventée, rien ne part.
  return null;
}

export type GoogleEventIn = { step: GoogleStep; submissionId: string; clientId: string; gclid: string; clickAt: number; at: number; consent: boolean; email?: string | null; value?: number | null };

/** L'événement Data Manager d'une étape, ou la raison de ne pas l'envoyer. Pure. */
export function buildGoogleEvent(e: GoogleEventIn, now: number): { event: Record<string, unknown>; transactionId: string; at: number } | { skip: string } {
  const at = Math.max(e.at, e.clickAt);
  if (at - e.clickAt > GOOGLE_CLICK_WINDOW_DAYS * DAY) return { skip: `plus de ${GOOGLE_CLICK_WINDOW_DAYS} jours après le clic : Google le refuserait` };
  if (at > now) return { skip: "date dans le futur" };
  const transactionId = `tim-${e.clientId}-${e.step}`;
  const consent = e.consent ? "CONSENT_GRANTED" : "CONSENT_DENIED";
  const em = e.consent ? hashEmailForGoogle(e.email) : null;
  const value = e.step === "won" && e.value && e.value > 0 ? Math.round(e.value * 100) / 100 : null;
  return {
    transactionId,
    at,
    event: {
      transactionId,
      eventTimestamp: new Date(at).toISOString(),
      eventSource: "OTHER",
      adIdentifiers: { gclid: e.gclid },
      consent: { adUserData: consent, adPersonalization: consent },
      ...(em ? { userData: { userIdentifiers: [{ emailAddress: em }] } } : {}),
      ...(value ? { conversionValue: value, currency: "EUR" } : {}),
    },
  };
}

/** Le corps d'un envoi vers une action de conversion. Pure. */
export const ingestBody = (cfg: GoogleConvConfig, step: GoogleStep, events: Record<string, unknown>[], validateOnly = false) => ({
  destinations: [{ operatingAccount: { accountType: "GOOGLE_ADS", accountId: cfg.customerId }, productDestinationId: cfg.actions[step] }],
  encoding: "HEX",
  ...(validateOnly ? { validateOnly: true } : {}),
  events,
});

/** Un refus de Google dit avec sa raison précise (champ et motif), son code HTTP en `status`. */
export function dataManagerError(status: number, text: string): Error & { status: number } {
  let detail = text.slice(0, 200);
  try {
    const e = (JSON.parse(text) as { error?: { message?: string; details?: { fieldViolations?: { field?: string; description?: string; reason?: string }[] }[] } }).error;
    const v = e?.details?.flatMap((d) => d.fieldViolations ?? []) ?? [];
    detail = v.length ? v.map((x) => `${x.field} : ${x.reason ?? x.description}`).join(" ; ") : (e?.message ?? detail);
  } catch {
    /* corps non JSON : gardé tel quel */
  }
  return Object.assign(new Error(`Google Ads (conversions) : erreur ${status} (${detail})`), { status });
}

/** POST vers la Data Manager API. Pas de suivi de connexion « Google Ads (lecture) » : un refus ici n'est pas une panne des lectures. */
async function dataManagerPost<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${await googleAccessToken()}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw dataManagerError(res.status, await res.text().catch(() => ""));
  return (await res.json()) as T;
}

type Post = <T>(url: string, body: unknown) => Promise<T>;
type Raw = Record<string, unknown>;
type Due = { sub: Raw; step: GoogleStep; built: { event: Record<string, unknown>; transactionId: string; at: number }; consent: boolean; value: number | null };

/**
 * Le passage : les demandes avec `gclid` des 90 derniers jours, leur fiche, son journal ; ce qui est dû part, ce qui
 * ne peut pas partir est noté. `validateOnly` : Google vérifie sans rien enregistrer, et rien n'est noté ici.
 */
export async function sendGoogleConversions(
  payload: Payload,
  opts: { now?: Date; env?: GoogleConvEnv; validateOnly?: boolean; post?: Post } = {},
): Promise<{ active: boolean; sent: number; skipped: number; failed: number; details: string[] }> {
  const env = opts.env ?? process.env;
  const now = opts.now ?? new Date();
  const out = { active: false, sent: 0, skipped: 0, failed: 0, details: [] as string[] };
  const cfg = googleConvConfig(env);
  if (!cfg || (!opts.validateOnly && !googleConvEnabled(env))) return out;
  out.active = true;
  const post: Post = opts.post ?? dataManagerPost;

  const since = new Date(now.getTime() - GOOGLE_CLICK_WINDOW_DAYS * DAY).toISOString();
  const subs = (
    await payload.find({ collection: "form-submissions", where: { and: [{ gclid: { exists: true } }, { gclid: { not_equals: "" } }, { createdAt: { greater_than_equal: since } }] }, pagination: false, depth: 0, overrideAccess: true })
  ).docs as unknown as Raw[];
  if (!subs.length) return out;
  const ids = subs.map((s) => s.id as number);
  const [done, files] = await Promise.all([
    payload.find({ collection: "google-ads-conversions", where: { submission: { in: ids } }, pagination: false, depth: 0, overrideAccess: true, select: { submission: true, step: true } as never }),
    payload.find({ collection: "partner-clients", where: { formSubmission: { in: ids } }, pagination: false, depth: 0, overrideAccess: true, select: { formSubmission: true, clientStatus: true, caPaye: true, createdAt: true } as never }),
  ]);
  const seen = new Set((done.docs as unknown as Raw[]).map((d) => `${idOf(d.submission)}|${d.step}`));
  const clients = files.docs as unknown as Raw[];
  const journal = clients.length
    ? ((
        await payload.find({ collection: "client-activities", where: { and: [{ client: { in: clients.map((c) => c.id) } }, { title: { like: "Étape" } }] }, pagination: false, depth: 0, overrideAccess: true, select: { client: true, title: true, occurredAt: true, createdAt: true } as never })
      ).docs as unknown as Raw[])
    : [];
  const transitionsOf = new Map<string, { at: number; to: string }[]>();
  for (const a of journal) {
    const t = parseTransition(String(a.title ?? ""));
    if (!t) continue;
    const key = String(idOf(a.client));
    transitionsOf.set(key, [...(transitionsOf.get(key) ?? []), { at: Date.parse(String(a.occurredAt ?? a.createdAt)), to: t.to }]);
  }
  const clientOf = new Map(clients.map((c) => [String(idOf(c.formSubmission)), c]));

  const record = (sub: Raw, step: GoogleStep, transactionId: string, status: "envoye" | "ignore", detail: string, extra: Raw = {}) =>
    payload.create({ collection: "google-ads-conversions", data: { submission: sub.id, step, transactionId, conversionActionId: cfg.actions[step], status, detail: detail.slice(0, 250), sentAt: now.toISOString(), ...extra } as never, overrideAccess: true });

  const due: Due[] = [];
  for (const sub of subs) {
    const client = clientOf.get(String(sub.id));
    if (!client) continue;
    const transitions = transitionsOf.get(String(client.id)) ?? [];
    const answers = (sub.answers ?? {}) as Raw;
    for (const step of ["qualified", "won"] as GoogleStep[]) {
      if (seen.has(`${sub.id}|${step}`)) continue;
      const at = reachedAt(step, transitions, Date.parse(String(client.createdAt)), String(client.clientStatus ?? ""));
      if (at == null) continue;
      const consent = sub.adsConsent === true;
      const value = step === "won" ? Number(client.caPaye ?? 0) || null : null;
      const built = buildGoogleEvent({ step, submissionId: String(sub.id), clientId: String(client.id), gclid: String(sub.gclid), clickAt: Date.parse(String(sub.createdAt)), at, consent, email: String(answers.email ?? "") || null, value }, now.getTime());
      if ("skip" in built) {
        if (!opts.validateOnly) await record(sub, step, `tim-${client.id}-${step}`, "ignore", built.skip, { consent });
        out.skipped++;
        out.details.push(`fiche ${client.id} (${step}) écartée : ${built.skip}`);
        continue;
      }
      due.push({ sub, step, built, consent, value: built.event.conversionValue ? Number(built.event.conversionValue) : null });
    }
  }

  for (const step of ["qualified", "won"] as GoogleStep[]) {
    const batch = due.filter((d) => d.step === step);
    if (!batch.length) continue;
    const send = (items: Due[]) => post<{ requestId?: string }>(ENDPOINT, ingestBody(cfg, step, items.map((d) => d.built.event), opts.validateOnly));
    const done = async (d: Due, requestId?: string) => {
      out.sent++;
      out.details.push(`fiche ${d.built.transactionId} : ${opts.validateOnly ? "valide" : "envoyée"} (${new Date(d.built.at).toISOString().slice(0, 10)})`);
      if (!opts.validateOnly) await record(d.sub, step, d.built.transactionId, "envoye", `reçu par Google${requestId ? ` (requête ${requestId})` : ""}`, { eventAt: new Date(d.built.at).toISOString(), value: d.value, consent: d.consent });
    };
    try {
      const r = await send(batch);
      for (const d of batch) await done(d, r.requestId);
    } catch (e) {
      // Refus en bloc : Google rejette tout le lot pour un seul événement invalide. On reprend un par un.
      const status = (e as { status?: number }).status;
      if (!status || status >= 500 || status === 401 || status === 403) {
        out.failed += batch.length;
        out.details.push(`${step} : envoi refusé (${(e as Error).message.slice(0, 300)})`);
        payload.logger.warn(`[google ads] conversions ${step} non envoyées, reprise au prochain passage : ${(e as Error).message}`);
        continue;
      }
      for (const d of batch) {
        try {
          const r = await send([d]);
          await done(d, r.requestId);
        } catch (err) {
          // Refusée pour elle-même : pas notée, elle repart au passage suivant (jusqu'à la fin des 90 jours).
          out.failed++;
          out.details.push(`${d.built.transactionId} refusée : ${(err as Error).message.slice(0, 300)}`);
        }
      }
    }
  }
  return out;
}
