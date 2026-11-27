import type { Payload } from "payload";

import { idOf } from "@/core/lib/relations";
import { parisDay } from "@/modules/ai-team/lib/format";

/**
 * CE QUE L'ÉQUIPE A DÉJÀ PRÉVU SUR UNE FICHE (25/11/2026 : « Jordan me parle de Gagneraud alors que j'ai déjà une tâche
 * prévue dans quelques semaines : je n'ai pas besoin d'intervenir »).
 *
 * Une tâche ouverte, datée d'aujourd'hui ou plus tard, dans l'historique de la fiche (appel, réunion, démo, à faire) :
 * quelqu'un a décidé quand agir. Aucun agent commercial n'a rien à y demander d'ici là. Une tâche en retard, elle, ne
 * compte pas. La règle est tenue par le code (dépôt, tri, ménage), pas seulement par la consigne des agents.
 */
export type Planned = { title: string; due: string };

export const PLANNED_RULE =
  "- UNE FICHE QUI A DÉJÀ UNE TÂCHE À VENIR (appel, réunion, démo) N'EST PAS POUR TOI : la direction a décidé quand agir. Même si l'affaire stagne ou que le dernier échange est vieux, tu n'y demandes rien avant cette date. Seule une tâche en retard, ou l'absence de toute tâche, te concerne.";

/** La prochaine tâche à venir d'une liste (la plus proche), ou null. Pure (testée). */
export function nextPlanned(tasks: { title?: string | null; done?: boolean | null; dueDate?: string | null }[], now: Date): Planned | null {
  const today = parisDay(now);
  const next = tasks
    .filter((t) => !t.done && t.dueDate && parisDay(new Date(t.dueDate)) >= today)
    .sort((a, b) => Date.parse(a.dueDate!) - Date.parse(b.dueDate!))[0];
  return next ? { title: String(next.title ?? "").trim() || "Tâche", due: parisDay(new Date(next.dueDate!)) } : null;
}

/** Les fiches (id) qui ont une tâche à venir, parmi celles-ci. */
export async function plannedTasks(payload: Payload, clients: (string | number)[], now: Date): Promise<Map<string, Planned>> {
  const ids = [...new Set(clients.map(String))].filter((x) => /^\d+$/.test(x));
  const out = new Map<string, Planned>();
  if (!ids.length) return out;
  const res = await payload.find({
    collection: "client-activities",
    // La veille comprise : le jour exact (heure de Paris) se juge ensuite.
    where: { and: [{ client: { in: ids } }, { type: { equals: "tache" } }, { done: { not_equals: true } }, { dueDate: { greater_than_equal: new Date(now.getTime() - 36 * 3_600_000).toISOString() } }] },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    select: { client: true, title: true, done: true, dueDate: true } as never,
  });
  const by = new Map<string, { title?: string | null; done?: boolean | null; dueDate?: string | null }[]>();
  for (const a of res.docs as unknown as { client: unknown; title?: string | null; done?: boolean | null; dueDate?: string | null }[]) {
    const c = String(idOf(a.client));
    by.set(c, [...(by.get(c) ?? []), a]);
  }
  for (const [c, list] of by) {
    const p = nextPlanned(list, now);
    if (p) out.set(c, p);
  }
  return out;
}

/** La fiche visée par le lien d'une tâche (« /admin/collections/partner-clients/33 »), ou null. Pure. */
export const clientIdOfUrl = (url: unknown): string | null => /\/collections\/partner-clients\/(\d+)(?:[/?#]|$)/.exec(String(url ?? ""))?.[1] ?? null;
/** La demande du site visée par le lien d'une tâche, ou null. Pure. */
export const submissionIdOfUrl = (url: unknown): string | null => /\/collections\/form-submissions\/(\d+)(?:[/?#]|$)/.exec(String(url ?? ""))?.[1] ?? null;

export const plannedFr = (p: Planned) => `« ${p.title} » le ${new Date(`${p.due}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" })}`;
