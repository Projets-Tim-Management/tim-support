import type { PayloadRequest, Where } from "payload";

import { idOf } from "@/core/lib/relations";
import { NEED_TITLE_PREFIX } from "@/modules/dev/hooks/need-journal";
import { markdownToPlain } from "@/modules/partner/lib/rich-text";

/**
 * « Activité commerciale » de l'accueil (02/12/2026) : tout ce qui s'est passé
 * sur les opportunités ces 15 derniers jours, le plus récent en haut — leads
 * entrants, changements d'étape, besoins ajoutés, notes, e-mails, tâches, journal. Un clic ouvre
 * la fiche.
 *
 * Tout vient de l'historique des opportunités (client-activities) : le journal
 * automatique y écrit déjà les leads et les étapes. Les tâches que les parcours
 * créent d'eux-mêmes sont écartées : ce ne sont pas des actions commerciales.
 */

export const FEED_DAYS = 15;
/** Au-delà, le fil est coupé (le compteur affiche « 150+ »). */
export const FEED_MAX = 150;

type FeedKind = "lead" | "etape" | "besoin" | "note" | "email" | "tache" | "journal";

export type FeedItem = {
  id: string;
  at: string;
  kind: FeedKind;
  label: string;
  company: string;
  /** Une phrase : la suite se coupe à l'écran par trois petits points. */
  text: string;
  href: string;
};

type Activity = {
  id: number | string;
  type?: string | null;
  title?: string | null;
  content?: string | null;
  occurredAt?: string | null;
  createdAt?: string | null;
  done?: boolean | null;
  emailDirection?: string | null;
  client?: unknown;
};

/** La première phrase d'un texte, sans mise en forme. */
export const firstSentence = (s?: string | null): string => {
  const flat = markdownToPlain(s ?? "").replace(/\s+/g, " ").trim();
  const m = /^(.+?[.!?…])(\s|$)/.exec(flat);
  return (m ? m[1] : flat).slice(0, 200);
};

/** Une ligne du fil, depuis une activité. Pure (testée). */
export function feedItem(a: Activity, company: string, href: string): FeedItem {
  const title = (a.title ?? "").trim();
  const body = firstSentence(a.content);
  const base = { id: String(a.id), at: a.occurredAt ?? a.createdAt ?? "", company, href };

  if (a.type === "systeme") {
    if (/^(Lead reçu|Opportunité créée)/.test(title)) return { ...base, kind: "lead", label: "Nouveau lead", text: body || title };
    const step = /^Étape : (.+)$/.exec(title);
    if (step) return { ...base, kind: "etape", label: "Étape", text: step[1] };
    if (title.startsWith(NEED_TITLE_PREFIX)) return { ...base, kind: "besoin", label: "Besoin", text: title.slice(NEED_TITLE_PREFIX.length) };
    return { ...base, kind: "journal", label: "Journal", text: title || body };
  }
  if (a.type === "email") {
    return { ...base, kind: "email", label: a.emailDirection === "recu" ? "E-mail reçu" : "E-mail", text: title || body };
  }
  if (a.type === "tache") return { ...base, kind: "tache", label: a.done ? "Tâche faite" : "Tâche", text: title || body };
  // Une note : son texte d'abord, c'est le commentaire qu'on veut lire.
  return { ...base, kind: "note", label: "Note", text: body || title };
}

export async function getOpportunityFeed(
  req: PayloadRequest,
  adminRoute: string,
  partnerId: number | string | null,
): Promise<FeedItem[]> {
  const { payload } = req;
  const now = Date.now();
  const since = new Date(now - FEED_DAYS * 86_400_000).toISOString();
  const where: Where = {
    and: [
      { occurredAt: { greater_than_equal: since } },
      { occurredAt: { less_than_equal: new Date(now).toISOString() } },
      { journeyRun: { exists: false } },
      ...(partnerId != null ? [{ partner: { equals: partnerId } }] : []),
    ],
  };
  const activities = await payload
    .find({
      collection: "client-activities",
      where,
      sort: "-occurredAt",
      limit: FEED_MAX,
      depth: 0,
      overrideAccess: true,
      req,
      select: { type: true, title: true, content: true, occurredAt: true, createdAt: true, done: true, emailDirection: true, client: true },
    })
    .then((r) => r.docs as Activity[])
    .catch(() => [] as Activity[]);

  const ids = [...new Set(activities.map((a) => idOf(a.client)).filter((v): v is number | string => v != null))];
  const names = new Map<string, string>();
  if (ids.length) {
    const clients = await payload
      .find({ collection: "partner-clients", where: { id: { in: ids } }, limit: ids.length, depth: 0, overrideAccess: true, req, select: { companyName: true } })
      .then((r) => r.docs)
      .catch(() => []);
    for (const c of clients) names.set(String(c.id), c.companyName ?? "");
  }

  return activities.flatMap((a) => {
    const id = idOf(a.client);
    if (id == null) return [];
    return [feedItem(a, names.get(String(id)) || "Opportunité", `${adminRoute}/collections/partner-clients/${id}`)];
  });
}
