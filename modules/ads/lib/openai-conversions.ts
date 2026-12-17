import type { Payload } from "payload";

import { idOf } from "@/core/lib/relations";
import { hashEmail, MAX_EVENT_AGE_MS } from "@/modules/ads/lib/conversions";

/**
 * RENVOYER À CHATGPT ADS LES DEMANDES DE DÉMO (17/12/2026), par l'API Conversions d'OpenAI — comme pour Meta. Le pixel
 * du site ne voit que les visiteurs dont le navigateur le charge ; l'envoi serveur rattrape les autres, et OpenAI ne
 * compte qu'une fois la même demande (même pixel, même `lead_created`, même identifiant).
 *
 *  - Un seul événement : `lead_created`, daté de la réception du formulaire.
 *  - **Seulement avec l'accord « Publicité »** du visiteur (même règle que Meta, décision du 29/10/2026) : sans lui,
 *    rien ne part, même haché.
 *  - L'identifiant est le `submissionId`, celui que le pixel joint en `event_id` depuis la PR n° 53 de tim-front. Rien
 *    ne part avant `OPENAI_ADS_CONVERSIONS_START` : les demandes d'avant n'ont pas cet identifiant côté pixel et
 *    compteraient double.
 *  - Envoyé : l'e-mail haché (SHA-256), l'URL de la page du formulaire, la référence de clic `oaiclid` (« oppref ») si
 *    elle existe. Jamais de nom, téléphone, message, IP ni navigateur.
 *  - Toutes les demandes avec l'accord, même sans clic ChatGPT : OpenAI le recommande (attribution après affichage).
 *  - Chaque demande envoyée, ou écartée pour de bon, est notée une fois (openai-ads-conversions, à part des
 *    conversions Meta). Un lot refusé est repris demande par demande (OpenAI refuse tout le lot pour un seul événement
 *    invalide) ; une demande refusée n'est PAS notée : elle repart au passage suivant, tant qu'elle a moins de 7 jours.
 *  - Seulement en production (la base est partagée avec le développement). L'essai (scripts/openai-conversions-essai.ts)
 *    fait contrôler une demande fictive en `validate_only` : OpenAI n'enregistre rien, et rien n'est noté ici.
 *
 * La clé n'apparaît jamais dans un message ni un journal.
 */

const ENDPOINT = "https://bzr.openai.com/v1/events";
/** OpenAI accepte jusqu'à 1 000 événements par envoi ; un lot plus petit limite ce qu'un refus fait reprendre. */
const BATCH = 100;
/** `oaiclid` est coupé à 500 caractères à la réception (modules/forms/lib/ingest.ts) : à la limite, il a pu l'être. */
const OPPREF_CAP = 500;
/** Jusqu'où l'on relit, pour noter une fois les demandes jamais parties (plus de 7 jours) sans tout relire. */
const LOOKBACK_DAYS = 90;

export type OpenAiConvEnv = Record<string, string | undefined>;
export type OpenAiConvConfig = { pixelId: string; apiKey: string; startAt: number };

/** La configuration, ou null s'il manque une variable ou si la date de début est illisible. Pure. */
export function openAiConvConfig(env: OpenAiConvEnv): OpenAiConvConfig | null {
  const apiKey = (env.OPENAI_ADS_CONVERSIONS_API_KEY ?? "").trim();
  const pixelId = (env.OPENAI_ADS_PIXEL_ID ?? "").trim();
  const start = (env.OPENAI_ADS_CONVERSIONS_START ?? "").trim();
  // Une date avec son heure et son fuseau : « 2026-12-18 » seul serait lu en UTC, une heure plus tôt qu'à Paris.
  const startAt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(start) ? Date.parse(start) : NaN;
  return apiKey && pixelId && Number.isFinite(startAt) ? { pixelId, apiKey, startAt } : null;
}

/** Les envois partent-ils d'ici ? Production seulement. Pure. */
export const openAiConvEnabled = (env: OpenAiConvEnv): boolean => Boolean(openAiConvConfig(env)) && env.VERCEL_ENV === "production";

export type OpenAiSubmissionIn = {
  submissionId: string;
  createdAt: string;
  adsConsent?: boolean | null;
  email?: string | null;
  oaiclid?: string | null;
  sourcePageUrl?: string | null;
};

export type OpenAiEvent = {
  id: string;
  type: "lead_created";
  timestamp_ms: number;
  action_source: "web";
  source_url: string;
  data: { type: "customer_action" };
  oppref?: string;
  user?: { emails_sha256: string[] };
};

/** La référence de clic à joindre, ou rien : absente, aperçu d'annonce, ou peut-être coupée. Pure. */
export function opprefOf(oaiclid?: string | null): string | null {
  const v = oaiclid ?? "";
  if (!v.trim() || v === "preview_mock" || v.length >= OPPREF_CAP) return null;
  return v;
}

const isUrl = (u?: string | null) => /^https?:\/\/[^/\s]+/i.test(u ?? "");

/**
 * L'événement d'une demande, ou la raison de ne pas l'envoyer. `final` : la raison ne changera jamais (plus de 7 jours,
 * pas d'URL, rien pour reconnaître la personne), à noter une fois ; sinon (pas d'accord, antérieure à la date de début)
 * rien n'est noté : si l'accord arrive ou si la date de début est corrigée, la demande est réexaminée. Pure.
 */
export function buildOpenAiEvent(s: OpenAiSubmissionIn, startAt: number, now: number): OpenAiEvent | { skip: string; final: boolean } {
  if (s.adsConsent !== true) return { skip: "pas d'accord « Publicité » du visiteur", final: false };
  const at = Date.parse(s.createdAt);
  if (!Number.isFinite(at)) return { skip: "date de la demande illisible", final: true };
  if (at < startAt) return { skip: "antérieure au début des envois (le pixel n'avait pas encore l'identifiant)", final: false };
  if (now - at > MAX_EVENT_AGE_MS) return { skip: "plus de 7 jours : OpenAI la refuserait", final: true };
  if (!s.submissionId) return { skip: "pas d'identifiant de soumission (le pixel ne pourrait pas être dédoublonné)", final: true };
  if (!isUrl(s.sourcePageUrl)) return { skip: "pas d'URL de la page du formulaire (obligatoire pour un événement web)", final: true };
  const em = hashEmail(s.email);
  const oppref = opprefOf(s.oaiclid);
  if (!em && !oppref) return { skip: "rien pour reconnaître la personne (ni e-mail valide, ni clic ChatGPT)", final: true };
  return {
    // Le même identifiant que le pixel du site (`event_id`) : OpenAI ne compte la demande qu'une fois.
    id: s.submissionId,
    type: "lead_created",
    timestamp_ms: at,
    action_source: "web",
    source_url: s.sourcePageUrl!,
    data: { type: "customer_action" },
    ...(oppref ? { oppref } : {}),
    ...(em ? { user: { emails_sha256: [em] } } : {}),
  };
}

/** Le corps d'un envoi. Pure. */
export const eventsBody = (events: OpenAiEvent[], validateOnly = false) => ({ ...(validateOnly ? { validate_only: true } : {}), events });

/** Un refus d'OpenAI, avec son code HTTP en `status` et sa raison (sans jamais la clé). */
export function openAiConvError(status: number, text: string): Error & { status: number } {
  let detail = text.replace(/\s+/g, " ").slice(0, 300);
  try {
    // { error: { message: "Invalid event at events[0]…", errors: [{ message: "Missing required field…" }] } } (essai du 17/12/2026)
    const e = (JSON.parse(text) as { error?: { message?: string; errors?: { message?: string }[] } | string; message?: string }) ?? {};
    const precise = typeof e.error === "object" ? (e.error.errors ?? []).map((x) => x.message).filter(Boolean) : [];
    detail = precise.length ? precise.join(" ; ") : ((typeof e.error === "string" ? e.error : e.error?.message) ?? e.message ?? detail);
  } catch {
    /* corps non JSON : gardé tel quel */
  }
  return Object.assign(new Error(`ChatGPT Ads (conversions) : erreur ${status} (${detail.slice(0, 300)})`), { status });
}

export type Post = (cfg: OpenAiConvConfig, body: unknown) => Promise<void>;

/** POST vers l'API Conversions. */
const conversionsPost: Post = async (cfg, body) => {
  const res = await fetch(`${ENDPOINT}?pid=${encodeURIComponent(cfg.pixelId)}`, {
    method: "POST",
    headers: { authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw openAiConvError(res.status, await res.text().catch(() => ""));
};

/**
 * Une demande FICTIVE, jamais celle d'un vrai prospect : pour l'essai et le bouton « Tester ». Elle passe par le même
 * `buildOpenAiEvent` que les vraies (accord, URL, e-mail haché), datée de maintenant. Pure.
 */
export function fictiveEvent(now: number): OpenAiEvent {
  const e = buildOpenAiEvent({ submissionId: `tim-essai-${now}`, createdAt: new Date(now).toISOString(), adsConsent: true, email: "essai@exemple.fr", sourcePageUrl: "https://tim-management.co/demo" }, now, now);
  if ("skip" in e) throw new Error(`demande fictive refusée : ${e.skip}`);
  return e;
}

/** Faire contrôler la demande fictive par OpenAI (`validate_only`) : rien n'est enregistré, ni chez eux ni ici. */
export async function validateFictive(env: OpenAiConvEnv = process.env, post: Post = conversionsPost): Promise<{ cfg: OpenAiConvConfig; body: ReturnType<typeof eventsBody> }> {
  const cfg = openAiConvConfig(env);
  if (!cfg) throw new Error("ChatGPT Ads (conversions) : il manque une variable (OPENAI_ADS_CONVERSIONS_API_KEY, OPENAI_ADS_PIXEL_ID, OPENAI_ADS_CONVERSIONS_START), ou la date de début est illisible.");
  const body = eventsBody([fictiveEvent(Date.now())], true);
  await post(cfg, body);
  return { cfg, body };
}

/** Le bouton « Tester » des connexions. */
export async function pingOpenAiConversions(env: OpenAiConvEnv = process.env, post: Post = conversionsPost): Promise<string> {
  const { cfg } = await validateFictive(env, post);
  const now = Date.now();
  const started = cfg.startAt <= now;
  return `ChatGPT Ads accepte la demande fictive (contrôlée, non enregistrée). Envois ${started ? "actifs" : "prévus"} depuis le ${new Date(cfg.startAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}${env.VERCEL_ENV === "production" ? "" : " — hors production, rien ne part"}.`;
}

/**
 * Ce que Sarah (cheffe ChatGPT Ads) doit savoir de l'envoi serveur, en une phrase : les conversions que l'API lui
 * montre viennent-elles du pixel seul, ou aussi du support ? Pure.
 */
export function serverSendLine(env: OpenAiConvEnv, now: number): string {
  const cfg = openAiConvConfig(env);
  if (!cfg || env.VERCEL_ENV !== "production") return "Les conversions comptées viennent du seul pixel du site : l'envoi serveur des demandes de démo (API Conversions) n'est pas encore actif.";
  const day = new Date(cfg.startAt).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
  if (cfg.startAt > now) return `Les conversions comptées viennent du seul pixel du site ; le support enverra aussi les demandes de démo (API Conversions, avec l'accord « Publicité ») à partir du ${day}.`;
  return `Depuis le ${day}, le support envoie aussi chaque demande de démo à ChatGPT Ads (API Conversions, avec l'accord « Publicité » du visiteur) ; OpenAI la dédoublonne avec le pixel. Une conversion comptée reste une demande, pas un lead qualifié.`;
}

type Raw = Record<string, unknown>;
type Due = { sub: Raw; event: OpenAiEvent };

/**
 * Le passage : les demandes avec l'accord depuis la date de début (90 jours au plus), pas encore notées ; celles de moins
 * de 7 jours partent, celles qui ne pourront jamais partir sont notées. L'essai, lui, n'envoie qu'une demande fictive
 * (`validateFictive`) : jamais les données d'un vrai prospect.
 */
export async function sendOpenAiConversions(
  payload: Payload,
  opts: { now?: Date; env?: OpenAiConvEnv; post?: Post } = {},
): Promise<{ active: boolean; sent: number; skipped: number; failed: number; details: string[] }> {
  const env = opts.env ?? process.env;
  const now = (opts.now ?? new Date()).getTime();
  const out = { active: false, sent: 0, skipped: 0, failed: 0, details: [] as string[] };
  const cfg = openAiConvConfig(env);
  if (!cfg || !openAiConvEnabled(env)) return out;
  if (cfg.startAt > now) return out;
  out.active = true;
  const post = opts.post ?? conversionsPost;

  const since = new Date(Math.max(cfg.startAt, now - LOOKBACK_DAYS * 86_400_000)).toISOString();
  const subs = (
    await payload.find({
      collection: "form-submissions",
      where: { and: [{ adsConsent: { equals: true } }, { createdAt: { greater_than_equal: since } }] },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      select: { submissionId: true, createdAt: true, adsConsent: true, oaiclid: true, sourcePageUrl: true, answers: true } as never,
    })
  ).docs as unknown as Raw[];
  if (!subs.length) return out;
  const done = await payload.find({ collection: "openai-ads-conversions", where: { submission: { in: subs.map((s) => s.id) } }, pagination: false, depth: 0, overrideAccess: true, select: { submission: true } as never });
  const seen = new Set((done.docs as unknown as Raw[]).map((d) => String(idOf(d.submission))));

  const record = (sub: Raw, status: "envoye" | "ignore", detail: string, event?: OpenAiEvent) =>
    payload.create({
      collection: "openai-ads-conversions",
      data: { submission: sub.id, eventId: String(sub.submissionId ?? ""), status, detail: detail.slice(0, 250), withOppref: Boolean(event?.oppref), eventAt: event ? new Date(event.timestamp_ms).toISOString() : null, sentAt: new Date(now).toISOString() } as never,
      overrideAccess: true,
    });

  const due: Due[] = [];
  for (const sub of subs) {
    if (seen.has(String(sub.id))) continue;
    const answers = (sub.answers ?? {}) as Raw;
    const built = buildOpenAiEvent(
      { submissionId: String(sub.submissionId ?? ""), createdAt: String(sub.createdAt), adsConsent: sub.adsConsent as boolean | null, email: String(answers.email ?? "") || null, oaiclid: (sub.oaiclid as string | null) ?? null, sourcePageUrl: (sub.sourcePageUrl as string | null) ?? null },
      cfg.startAt,
      now,
    );
    if ("skip" in built) {
      if (!built.final) continue;
      await record(sub, "ignore", built.skip);
      out.skipped++;
      out.details.push(`demande ${String(sub.id)} écartée : ${built.skip}`);
      continue;
    }
    due.push({ sub, event: built });
  }

  const ok = async (d: Due) => {
    out.sent++;
    out.details.push(`demande ${String(d.sub.id)} : envoyée${d.event.oppref ? " (avec clic ChatGPT)" : ""}`);
    await record(d.sub, "envoye", `reçue par ChatGPT Ads${d.event.oppref ? ", avec la référence de clic" : ""}`, d.event);
  };
  for (let i = 0; i < due.length; i += BATCH) {
    const batch = due.slice(i, i + BATCH);
    const send = (items: Due[]) => post(cfg, eventsBody(items.map((d) => d.event)));
    try {
      await send(batch);
      for (const d of batch) await ok(d);
    } catch (e) {
      const status = (e as { status?: number }).status;
      // Panne, clé refusée, trop de requêtes : rien n'est noté, tout repart au passage suivant.
      if (!status || status >= 500 || status === 401 || status === 403 || status === 429 || batch.length === 1) {
        out.failed += batch.length;
        out.details.push(`envoi refusé : ${(e as Error).message.slice(0, 300)}`);
        payload.logger.warn(`[chatgpt ads] conversions non envoyées, reprise au prochain passage : ${(e as Error).message}`);
        continue;
      }
      // Refus en bloc : un seul événement invalide fait échouer tout le lot. On reprend un par un.
      for (const d of batch) {
        try {
          await send([d]);
          await ok(d);
        } catch (err) {
          // Refusée pour elle-même : pas notée, elle repart au passage suivant (tant qu'elle a moins de 7 jours).
          out.failed++;
          out.details.push(`demande ${String(d.sub.id)} refusée : ${(err as Error).message.slice(0, 300)}`);
        }
      }
    }
  }
  return out;
}
