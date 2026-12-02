import type { Payload } from "payload";

import { parisNow, type ParisNow } from "@/modules/ads/agent/followup";
import { CLIENTS_KEY, COM_CHIEF } from "@/modules/ai-team/lib/commercial";
import { memberByKey } from "@/modules/ai-team/lib/shared-data";
import { generateDesign } from "@/modules/marketing/lib/email-design/generate-server";

/**
 * LA LETTRE DES NOUVEAUTÉS, PRÉPARÉE PAR MALO (03/12/2026) — « envoyer des
 * nouveautés de temps en temps, une fois tous les deux mois ». Le premier lundi
 * de février, avril, juin, août, octobre et décembre, dès 9 h (après la santé
 * des clients), Malo lit les développements livrés depuis la lettre précédente
 * (fonctionnalités et évolutions, pas les corrections), compose la lettre avec
 * les blocs de l'éditeur de designs, l'enregistre en BROUILLON et dépose une
 * tâche dans « Mes tâches » avec le lien.
 *
 * RIEN N'EST ENVOYÉ : la direction relit, ajuste, ajoute ses captures et envoie
 * depuis l'e-mail de masse, aux destinataires qu'elle choisit. Rien de livré sur
 * la période : pas de lettre, Malo le dit simplement.
 *
 * La période se RÉSERVE avant l'appel (la tâche est créée d'abord) : un appel
 * qui échoue n'est pas relancé à chaque réveil ; « Préparer maintenant » reste
 * possible. L'appel passe le budget et la pause de l'équipe commerciale.
 */

const NEWS_TITLE = "Lettre des nouveautés";
/** Sans lettre précédente : les deux derniers mois. */
const DEFAULT_WINDOW_DAYS = 62;
const MAX_DEVS = 40;
/** La tâche pendant la préparation ; passé STALE_MS sans lien, la préparation a été coupée. */
const PREPARING = "prépare la lettre des nouveautés";
const STALE_MS = 15 * 60_000;
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Le premier lundi d'un mois pair (février, avril…), dès 9 h à Paris. Pur. */
export const isNewsDay = (p: ParisNow): boolean => {
  const month = Number(p.date.slice(5, 7));
  return p.weekday === 1 && p.dayOfMonth <= 7 && month % 2 === 0 && p.hour >= 9;
};

/** Les deux mois que couvre la lettre préparée en `date` (AAAA-MM-JJ) : « octobre-novembre 2026 ». Pur. */
export function newsLabel(date: string): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1; // 0-11 : le mois de préparation
  const first = { m: (m + 10) % 12, y: m < 2 ? y - 1 : y };
  const second = { m: (m + 11) % 12, y: m < 1 ? y - 1 : y };
  return first.y === second.y ? `${MONTHS[first.m]}-${MONTHS[second.m]} ${second.y}` : `${MONTHS[first.m]} ${first.y}-${MONTHS[second.m]} ${second.y}`;
}

type Dev = { title?: string | null; description?: string | null; type?: string | null; deliveredAt?: string | null };

/** La demande faite à Claude : les nouveautés livrées, et la forme attendue de la lettre. Pur. */
export function newsBrief(devs: Dev[], label: string): string {
  const lines = devs.map((d) => {
    const desc = (d.description ?? "").replace(/\s+/g, " ").trim().slice(0, 280);
    return `- ${d.title?.trim()}${d.type === "evolution" ? " (amélioration)" : ""}${desc ? ` : ${desc}` : ""}`;
  });
  return [
    `La lettre des nouveautés de TIM Management (${label}), pour nos clients et nos prospects. Voici ce que l'équipe a livré sur la période :`,
    "",
    ...lines,
    "",
    "Forme attendue :",
    `- en-tête avec la mention « Nouveautés · ${label} » ;`,
    "- une accroche qui donne le ton de la période (pastille « ✨ Nouveautés »), un bouton vers le site support ;",
    "- puis 3 à 6 nouveautés phares, regroupées par thème si c'est plus clair (tuiles ou cartes), chacune avec le lien vers sa fiche du site support quand elle existe ;",
    "- s'il en reste, un court texte « Et aussi : … » qui les cite en une phrase chacune, sans lien inventé ;",
    "- un bandeau final qui invite à les essayer, et la signature habituelle.",
    "Ne parle que de ce qui est listé ci-dessus. Pas de conversation fictive dans cette lettre.",
  ].join("\n");
}

export type NewsResult = { status: "faite" | "pas-encore" | "deja-faite" | "pause" | "echec"; message?: string; findings?: number; designId?: string };

export async function runNewsLetter(payload: Payload, opts: { now?: Date; force?: boolean } = {}): Promise<NewsResult> {
  const now = opts.now ?? new Date();
  const p = parisNow(now);
  if (!opts.force && !isNewsDay(p)) return { status: "pas-encore" };

  const malo = await memberByKey<{ id: number | string; name: string; active?: boolean | null }>(payload, CLIENTS_KEY, { name: true, active: true });
  const jordan = await memberByKey<{ id: number | string; name: string; active?: boolean | null }>(payload, COM_CHIEF, { name: true, active: true });
  if (!malo || !jordan) return { status: "echec", message: "Malo ou Jordan est introuvable dans l'équipe." };
  // La pause d'un chef arrête son équipe : vérifiée AVANT de réserver la période, sinon la lettre serait perdue.
  if (malo.active === false || jordan.active === false) return { status: "pause", message: `${malo.active === false ? malo.name : jordan.name} est en pause.` };

  const label = newsLabel(p.date);
  const title = `${NEWS_TITLE} — ${label}`;
  const same = await payload.find({ collection: "ai-team-requests", where: { title: { equals: title } }, sort: "-createdAt", limit: 1, depth: 0, overrideAccess: true });
  if (same.docs.length && !opts.force) {
    // Une préparation coupée en route (requête arrêtée pendant l'appel) laissait la tâche sur « prépare… »
    // pour toujours : passé un quart d'heure sans lien, elle le dit et invite à relancer.
    const t = same.docs[0] as { id: number | string; url?: string | null; why?: string | null; createdAt?: string };
    if (!t.url && t.why?.includes(PREPARING) && now.getTime() - Date.parse(t.createdAt ?? "") > STALE_MS) {
      await payload.update({ collection: "ai-team-requests", id: t.id, data: { why: `La préparation de la lettre a été interrompue. Relancez « Préparer maintenant » sur la fiche de ${malo.name}.` } as never, overrideAccess: true });
    }
    return { status: "deja-faite" };
  }

  // Depuis la lettre précédente d'une AUTRE période qui a abouti (une lettre préparée, ou « rien de livré »),
  // sinon les deux derniers mois. Une lettre échouée ou refaite ne déplace pas le point de départ.
  const previous = await payload.find({
    collection: "ai-team-requests",
    where: {
      and: [
        { title: { like: `${NEWS_TITLE} — ` } },
        { title: { not_equals: title } },
        { or: [{ url: { exists: true } }, { status: { equals: "faite" } }] },
      ],
    },
    sort: "-createdAt",
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });
  const since = (previous.docs[0] as { createdAt?: string } | undefined)?.createdAt ?? new Date(now.getTime() - DEFAULT_WINDOW_DAYS * 86_400_000).toISOString();

  // La période se réserve AVANT l'appel : la tâche existe, un échec n'est pas relancé à chaque réveil.
  const request = await payload.create({
    collection: "ai-team-requests",
    data: { member: jordan.id, kind: "a-faire", status: "ouverte", title, why: `${malo.name} ${PREPARING}…`, origin: "agent", channel: "tous", proposedBy: CLIENTS_KEY } as never,
    overrideAccess: true,
  });
  const update = (data: Record<string, unknown>) => payload.update({ collection: "ai-team-requests", id: request.id, data: data as never, overrideAccess: true });

  try {
    const res = await payload.find({
      collection: "developments",
      where: { and: [{ deliveredAt: { greater_than: since } }, { type: { in: ["feature", "evolution"] } }] },
      sort: "deliveredAt",
      limit: MAX_DEVS,
      depth: 0,
      overrideAccess: true,
      select: { title: true, description: true, type: true, deliveredAt: true },
    });
    const devs = res.docs as Dev[];
    const fromDay = new Date(since).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long" });
    if (!devs.length) {
      await update({ status: "faite", why: `Aucune fonctionnalité ni amélioration livrée depuis le ${fromDay} : pas de lettre cette fois (${malo.name}).` });
      return { status: "faite", findings: 0, message: "rien de livré sur la période" };
    }

    const g = await generateDesign(payload, newsBrief(devs, label), { spend: { kind: "commercial", detail: `lettre des nouveautés (${malo.name})`, now } });
    const design = await payload.create({
      collection: "email-designs",
      data: { name: `Nouveautés ${label} (proposition de ${malo.name})`, subject: g.subject, preheader: g.preheader, design: g.design } as never,
      overrideAccess: true,
    });
    await update({
      why: `${malo.name} a préparé la lettre des nouveautés : ${devs.length} développement${devs.length > 1 ? "s" : ""} livré${devs.length > 1 ? "s" : ""} depuis le ${fromDay}. Rien n'est envoyé.`,
      url: `/admin/emails-de-masse/design?id=${design.id}`,
      steps: [
        "Relire le design et corriger ce qui doit l'être",
        "Ajouter les captures des nouveautés (médiathèque)",
        "S'envoyer un test depuis l'aperçu",
        "L'envoyer depuis E-mail de masse : choisir le design, puis les destinataires",
      ],
    });
    return { status: "faite", findings: devs.length, designId: String(design.id), message: `${devs.length} nouveauté(s), design ${design.id}` };
  } catch (err) {
    const message = (err as Error).message.slice(0, 300);
    await update({ why: `La préparation de la lettre a échoué (${message}). Relancez « Préparer maintenant » sur la fiche de ${malo.name}.` }).catch(() => undefined);
    return { status: "echec", message };
  }
}
