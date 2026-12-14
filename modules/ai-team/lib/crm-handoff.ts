import type { Payload } from "payload";

import { clientIdOfUrl } from "@/modules/ai-team/lib/planned";

/**
 * LE COMMERCIAL AU CAS PAR CAS VA DANS LE CRM (décision du 12/12/2026 : « toute la partie commerciale, je la fais de
 * base »). Appeler un client, relancer un essai, une facture en retard : ce n'est plus une tâche de « Mes tâches »,
 * c'est une tâche sur la fiche, là où la direction travaille déjà ses clients et prospects.
 *
 * Une fiche qui a déjà une tâche ouverte (quelle que soit sa date) n'en reçoit pas une de plus : quelqu'un a déjà
 * prévu d'agir. La tâche posée compte ensuite comme « prévue » pour les agents (lib/planned) : ils n'y reviennent pas.
 */

export type CrmHandoff = { url: string; title: string; why: string; steps: string[]; message?: string; urgent?: boolean; from: string };

/** Le détail de la tâche, tel qu'il s'affiche sur la fiche. Pure (testée). */
export function crmTaskContent(h: CrmHandoff): string {
  const steps = h.steps.filter(Boolean);
  return [`Proposé par ${h.from}${h.why ? ` : ${h.why}` : "."}`, steps.length ? `Étapes :\n${steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : "", h.message ? `Message proposé :\n${h.message}` : ""].filter(Boolean).join("\n\n").slice(0, 8_000);
}

/** Le genre de tâche du CRM d'après le titre : un appel, un e-mail, ou à faire. Pure (testée). */
export const crmTaskKind = (title: string): "appel" | "email" | "a-faire" => (/^\s*(🔴 Urgent — )?(appeler|rappeler|téléphoner)/i.test(title) ? "appel" : /^\s*(🔴 Urgent — )?(écrire|envoyer|répondre)/i.test(title) ? "email" : "a-faire");

/**
 * Pose la tâche sur la fiche visée par le lien. Rend « posee », « deja-prevue » (une tâche ouverte existe), ou
 * « sans-fiche » (le lien ne mène pas à une fiche client : rien n'est posé).
 */
export async function handOffToCrm(payload: Payload, h: CrmHandoff, now: Date): Promise<"posee" | "deja-prevue" | "sans-fiche"> {
  const client = clientIdOfUrl(h.url);
  if (!client) return "sans-fiche";
  const open = await payload.count({ collection: "client-activities", where: { and: [{ client: { equals: Number(client) } }, { type: { equals: "tache" } }, { done: { not_equals: true } }] }, overrideAccess: true });
  if (open.totalDocs) return "deja-prevue";
  await payload.create({
    collection: "client-activities",
    data: { client: Number(client), type: "tache", taskKind: crmTaskKind(h.title), title: h.title.replace(/^🔴 Urgent — /, "").slice(0, 200), dueDate: now.toISOString(), content: crmTaskContent(h), highPriority: Boolean(h.urgent) } as never,
    overrideAccess: true,
  });
  return "posee";
}
