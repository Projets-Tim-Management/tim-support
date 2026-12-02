import { sql } from "@payloadcms/db-postgres";
import type { Payload } from "payload";

import { isSuppressed, unsubscribeHeaders, unsubscribeUrl } from "@/core/lib/email-suppression";
import { execSql, rowsOf } from "@/core/lib/raw-sql";
import { renderDesign } from "@/modules/marketing/lib/email-design/render";
import { normalizeDesign, type Design } from "@/modules/marketing/lib/email-design/types";
import { buildMassEmail } from "@/modules/marketing/lib/mass-email";
import { pauseReason, pickBatch, PAUSE_MIN_SENT, reputationCounts, sinceBaseline, type QueuedRecipient, type Reputation } from "@/modules/marketing/lib/mass-email-pacing";
import { getTaggedEvents } from "@/modules/support/lib/brevo";

/**
 * La file d'envoi de l'e-mail de masse (03/12/2026) : une campagne lancée part
 * par lots (voir mass-email-pacing.ts), le premier tout de suite, les suivants à
 * chaque réveil (/api/cron/mass-email, toutes les 5 minutes).
 *
 * Chaque lot prend la main sur la campagne par un BAIL en base (une requête
 * conditionnelle), plus long que la durée maximale d'une requête : le réveil et
 * un clic simultanés n'envoient jamais deux fois la même adresse. Le bail rendu
 * en fin de lot court encore jusqu'à 4 min 30 après le DÉBUT du lot : deux lots
 * ne partent jamais à quelques secondes d'écart, les plafonds valent bien « par
 * 5 minutes ».
 *
 * Les adresses servies sont enregistrées après chaque groupe de cinq, et le lot
 * s'arrête de lui-même bien avant la limite de durée : une requête coupée ne
 * laisse au plus que cinq envois non notés.
 *
 * Avant chaque e-mail, la liste d'exclusion est relue : une personne désinscrite
 * entre deux lots n'en reçoit plus. « Suspendre » cliqué pendant un lot est
 * respecté : la fin du lot ne remet jamais la campagne en envoi.
 */

/** Ce qui part, figé au lancement : le message ou le design, l'expéditeur, la signature. */
export type CampaignMessage = {
  subject: string;
  body: string;
  closing: string;
  preheader?: string;
  designId?: string | null;
  /** Le design tel qu'il était au lancement : le modifier ensuite ne change pas la campagne. */
  design?: Design | null;
  signature: { html: string; text: string };
  from: string;
  replyTo: string;
  /** Les rejets et plaintes au moment de la dernière reprise : l'arrêt automatique ne juge que la suite. */
  baseline?: Reputation | null;
};

/** Le message pour une adresse : le design s'il y en a un, sinon le texte et la signature. Partagé par l'aperçu, le test et la file. */
export function buildCampaignEmail(message: Omit<CampaignMessage, "from" | "replyTo">, design: Design | null, firstName: string | null, to: string | null) {
  return design
    ? renderDesign(design, { subject: message.subject, preheader: message.preheader, firstName, recipientEmail: to, unsubscribeUrl: to ? unsubscribeUrl(to) : null })
    : buildMassEmail({ ...message, firstName });
}

/** Le design enregistré, relu et conformé ; null s'il n'existe plus. */
export async function loadDesign(payload: Payload, id: string | null | undefined): Promise<{ name: string; preheader: string | null; design: Design } | null> {
  if (!id) return null;
  const doc = (await payload.findByID({ collection: "email-designs", id, depth: 0, overrideAccess: true }).catch(() => null)) as {
    name?: string;
    preheader?: string | null;
    design?: unknown;
  } | null;
  return doc ? { name: doc.name ?? "Design", preheader: doc.preheader ?? null, design: normalizeDesign(doc.design) } : null;
}

/** Le bail : plus long que la durée maximale d'une requête (5 min), pour qu'aucun autre lot ne parte pendant celui-ci. */
const LEASE_SEC = 360;
/** L'écart minimal entre le début de deux lots. */
const SPACING_SEC = 270;
/** Au-delà, le lot s'arrête et laisse la suite au réveil suivant (la requête est coupée à 300 s). */
const SEND_BUDGET_MS = 200_000;
/** Envois simultanés. */
const PARALLEL = 5;

/** Prend la main sur une campagne en cours d'envoi ; faux si une autre exécution l'a déjà, ou si le lot précédent est trop récent. */
async function claim(payload: Payload, id: number | string): Promise<boolean> {
  const rows = rowsOf(
    await execSql(
      payload,
      sql`UPDATE "mass_email_campaigns" SET "lease_until" = now() + make_interval(secs => ${LEASE_SEC})
          WHERE "id" = ${Number(id)} AND "status" = 'envoi' AND ("lease_until" IS NULL OR "lease_until" < now()) RETURNING "id"`,
    ),
  );
  return rows.length > 0;
}

/**
 * Clôt le lot. Le statut ne change que si la campagne est ENCORE en envoi : une
 * suspension faite pendant le lot l'emporte. Toujours en envoi, le bail court
 * jusqu'à 4 min 30 après le début du lot ; sinon il est rendu.
 */
async function settle(payload: Payload, id: number | string, status: "envoi" | "terminee" | "suspendue", reason: string | null = null) {
  await execSql(
    payload,
    sql`UPDATE "mass_email_campaigns" SET
          "paused_reason" = CASE WHEN "status" = 'envoi' THEN ${reason}::varchar ELSE "paused_reason" END,
          "lease_until" = CASE WHEN "status" = 'envoi' AND ${status}::text = 'envoi'
                               THEN GREATEST(now(), "lease_until" - make_interval(secs => ${LEASE_SEC - SPACING_SEC}))
                               ELSE NULL END,
          "status" = CASE WHEN "status" = 'envoi' THEN ${status}::"enum_mass_email_campaigns_status" ELSE "status" END
        WHERE "id" = ${Number(id)}`,
  );
}

type CampaignDoc = { id: number | string; tag: string; status?: string; message?: CampaignMessage; recipients?: QueuedRecipient[] };
type BatchResult = { sent: number; suppressed: number; failed: number; pending: number; status: string; pausedReason?: string };

const tally = (recipients: QueuedRecipient[]) => ({
  sentCount: recipients.filter((r) => r.status === "sent").length,
  suppressedCount: recipients.filter((r) => r.status === "suppressed").length,
  failedCount: recipients.filter((r) => r.status === "failed").length,
});

/** Envoie le prochain lot d'une campagne. Null si elle n'est pas à envoyer, ou déjà prise par une autre exécution. */
export async function runCampaignBatch(payload: Payload, id: number | string, deadline = Date.now() + SEND_BUDGET_MS): Promise<BatchResult | null> {
  if (!(await claim(payload, id))) return null;
  try {
    const c = (await payload.findByID({ collection: "mass-email-campaigns", id, depth: 0, overrideAccess: true }).catch(() => null)) as CampaignDoc | null;
    let recipients = c?.recipients ?? [];
    const pendingCount = () => recipients.filter((r) => r.status === "pending").length;
    if (!c?.message) {
      await settle(payload, id, "suspendue", "Campagne illisible : relancez-la depuis l'écran.");
      return null;
    }
    const message = c.message;

    // Les rejets et plaintes remontés par Brevo depuis la dernière reprise : au-delà du seuil, on s'arrête.
    const sentTo = recipients.filter((r) => r.status === "sent").map((r) => r.email);
    if (sentTo.length - (message.baseline?.sent ?? 0) >= PAUSE_MIN_SENT) {
      const counts = await getTaggedEvents(c.tag, 7)
        .then((events) => reputationCounts(events, sentTo))
        .catch(() => null);
      const reason = counts ? pauseReason(sinceBaseline({ sent: sentTo.length, ...counts }, message.baseline)) : null;
      if (reason) {
        payload.logger.warn(`[e-mail de masse] campagne ${id} arrêtée : ${reason}`);
        await settle(payload, id, "suspendue", reason);
        return { sent: 0, suppressed: 0, failed: 0, pending: pendingCount(), status: "suspendue", pausedReason: reason };
      }
    }

    // Le design figé au lancement ; les campagnes lancées avant ce figement relisent l'enregistré.
    const design = message.design ? normalizeDesign(message.design) : message.designId ? (await loadDesign(payload, message.designId))?.design : null;
    if (message.designId && !design) {
      await settle(payload, id, "suspendue", "Le design de cette campagne a été supprimé.");
      return null;
    }

    const send = async (r: QueuedRecipient): Promise<QueuedRecipient["status"]> => {
      if (await isSuppressed(payload, r.email)) return "suppressed";
      try {
        const mail = buildCampaignEmail(message, design ?? null, r.firstName, r.email);
        await payload.sendEmail({
          to: r.email,
          from: message.from,
          replyTo: message.replyTo,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          headers: { ...unsubscribeHeaders(r.email), "X-Mailin-Tag": c.tag },
        });
        return "sent";
      } catch (err) {
        payload.logger.error(`[e-mail de masse] non parti vers ${r.email} : ${err}`);
        return "failed";
      }
    };

    // Cinq envois à la fois, enregistrés aussitôt ; le lot respecte les plafonds par domaine et le temps imparti.
    const batch = pickBatch(recipients);
    const result = { sent: 0, suppressed: 0, failed: 0 };
    for (let i = 0; i < batch.length && Date.now() < deadline; i += PARALLEL) {
      const part = batch.slice(i, i + PARALLEL);
      const done = await Promise.all(part.map(send));
      const outcome = new Map(part.map((r, j) => [r.email, done[j]]));
      done.forEach((s) => result[s as keyof typeof result]++);
      recipients = recipients.map((r) => (outcome.has(r.email) ? { ...r, status: outcome.get(r.email)! } : r));
      await payload.update({ collection: "mass-email-campaigns", id, data: { recipients, ...tally(recipients) } as never, overrideAccess: true });
    }

    const pending = pendingCount();
    const status = pending ? "envoi" : "terminee";
    await settle(payload, id, status);
    return { ...result, pending, status };
  } catch (err) {
    // Le bail reste posé jusqu'à son terme : le réveil suivant reprendra où les enregistrements se sont arrêtés.
    payload.logger.error(`[e-mail de masse] lot de la campagne ${id} interrompu : ${err}`);
    throw err;
  }
}

/** Le réveil : un lot pour chaque campagne en cours d'envoi, la plus ancienne d'abord. */
export async function tickCampaigns(payload: Payload): Promise<{ campaigns: number; sent: number }> {
  const active = await payload
    .find({ collection: "mass-email-campaigns", where: { status: { equals: "envoi" } }, sort: "sentAt", limit: 10, depth: 0, overrideAccess: true, select: { status: true } })
    .catch(() => null);
  // Un seul temps imparti pour tout le réveil : la requête est coupée à 300 s, quelle que soit la campagne en cours.
  const deadline = Date.now() + SEND_BUDGET_MS;
  let sent = 0;
  for (const c of active?.docs ?? []) {
    if (Date.now() > deadline - 20_000) break;
    sent += (await runCampaignBatch(payload, c.id, deadline).catch(() => null))?.sent ?? 0;
  }
  return { campaigns: active?.docs.length ?? 0, sent };
}
