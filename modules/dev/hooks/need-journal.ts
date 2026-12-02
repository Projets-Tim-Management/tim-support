import type { CollectionAfterChangeHook } from "payload";

import { relId } from "@/core/lib/relations";
import { logActivity } from "@/modules/partner/lib/journal";

/**
 * « Besoin ajouté » dans l'historique de l'opportunité (02/12/2026) : quand un
 * client devient demandeur d'un développement (onglet Besoins de sa fiche, ou
 * « Demandé par » du développement), sa fiche le raconte, et l'accueil le
 * montre dans « Activité commerciale ». Seuls les NOUVEAUX demandeurs comptent :
 * réenregistrer le développement n'écrit rien.
 */

/** Le début du titre de la ligne d'historique : l'accueil le reconnaît (admin/dashboard/data-feed.ts). */
export const NEED_TITLE_PREFIX = "Besoin ajouté : ";

const idsOf = (v: unknown): number[] =>
  (Array.isArray(v) ? v : v == null ? [] : [v]).map(relId).filter((id): id is number => id != null);

/** Les demandeurs présents après l'enregistrement et absents avant. Pur (testé). */
export const newRequesters = (after: unknown, before: unknown): number[] => {
  const had = new Set(idsOf(before));
  return [...new Set(idsOf(after))].filter((id) => !had.has(id));
};

export const journalNeeds: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req, context }) => {
  // Une fusion de fiches transfère une demande existante, une duplication la recopie : ce n'est pas un nouveau besoin.
  if (context?.skipNeedJournal) return doc;
  const added = newRequesters(doc.opportunities, operation === "create" ? [] : previousDoc?.opportunities);
  const title = `${NEED_TITLE_PREFIX}« ${String(doc.title ?? "").trim() || `développement n° ${doc.id}`} »`;
  // Même transaction que le développement (voir journal.ts) : un échec annule tout plutôt que de mentir.
  for (const client of added) await logActivity(req.payload, { client, title, req });
  return doc;
};
