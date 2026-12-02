/**
 * Le rythme de l'e-mail de masse (03/12/2026) : ne pas tout envoyer d'un coup.
 *
 * Gmail, Outlook et surtout les fournisseurs français (Orange, SFR, Free, La
 * Poste) freinent ou classent en indésirable un domaine qui envoie beaucoup à la
 * fois. Une campagne part donc par lots, un lot à chaque réveil (toutes les
 * 5 minutes) : un plafond par lot, un plafond par domaine destinataire, plus bas
 * chez les fournisseurs les plus stricts. Environ 600 e-mails à l'heure, assez
 * pour nos campagnes, sans abîmer la réputation de l'adresse d'envoi.
 *
 * La campagne s'arrête d'elle-même si les rejets ou les plaintes remontés par
 * Brevo dépassent un seuil : continuer, c'est abîmer l'adresse pour tous les
 * autres e-mails du support (tickets compris).
 *
 * Pur : les règles se testent sans base ni envoi.
 */

/** Combien d'e-mails partent à chaque réveil, au plus. */
export const PER_BATCH = 50;
/** Au plus, par domaine destinataire et par réveil. */
export const PER_DOMAIN = 12;
/** Au plus, par fournisseur strict et par réveil (tous ses domaines confondus). */
export const PER_STRICT_PROVIDER = 5;

/** Les fournisseurs qui limitent le plus les envois en nombre, avec tous leurs domaines. */
const STRICT_PROVIDERS: Record<string, string> = {
  "orange.fr": "orange",
  "wanadoo.fr": "orange",
  "sfr.fr": "sfr",
  "neuf.fr": "sfr",
  "cegetel.net": "sfr",
  "free.fr": "free",
  "aliceadsl.fr": "free",
  "laposte.net": "laposte",
};

export type QueuedRecipient = { email: string; firstName: string | null; status: "pending" | "sent" | "suppressed" | "failed" };

/** Le groupe auquel une adresse est comptée : son fournisseur strict, sinon son domaine. */
const groupOf = (email: string): { key: string; cap: number } => {
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  const provider = STRICT_PROVIDERS[domain];
  return provider ? { key: `fai:${provider}`, cap: PER_STRICT_PROVIDER } : { key: domain, cap: PER_DOMAIN };
};

/**
 * Le prochain lot : les adresses en attente, dans l'ordre, tant que les plafonds
 * le permettent. Une adresse bloquée par le plafond de son domaine attend le
 * réveil suivant, sans retenir les autres domaines.
 */
export function pickBatch(recipients: QueuedRecipient[], perBatch = PER_BATCH): QueuedRecipient[] {
  const used = new Map<string, number>();
  const out: QueuedRecipient[] = [];
  for (const r of recipients) {
    if (out.length >= perBatch) break;
    if (r.status !== "pending") continue;
    const g = groupOf(r.email);
    const n = used.get(g.key) ?? 0;
    if (n >= g.cap) continue;
    used.set(g.key, n + 1);
    out.push(r);
  }
  return out;
}

/**
 * Combien de réveils il faut pour servir ces adresses, plafonds compris : 200
 * adresses Orange ne partent pas en 4 lots mais en 40. Sert à annoncer la durée.
 */
export function batchesNeeded(emails: string[]): number {
  let queue: QueuedRecipient[] = emails.map((email) => ({ email, firstName: null, status: "pending" }));
  let n = 0;
  while (queue.length) {
    const sent = new Set(pickBatch(queue));
    queue = queue.filter((r) => !sent.has(r));
    n++;
  }
  return n;
}

/** À partir de combien d'envois on juge les taux (en dessous, un seul rejet ferait 10 %). */
export const PAUSE_MIN_SENT = 40;
/** Rejets définitifs (adresse inexistante) : au-delà, la liste est douteuse. */
const MAX_BOUNCE_RATE = 0.05;
/** Plaintes pour spam : le seuil que Gmail et Yahoo demandent aux expéditeurs de ne pas dépasser. */
const MAX_SPAM_RATE = 0.003;

export type Reputation = { sent: number; bounced: number; spam: number };

/**
 * Ce qui est jugé : ce qui est parti DEPUIS la dernière reprise. Sans ce point de
 * départ, une campagne arrêtée puis reprise serait re-suspendue aussitôt, sur les
 * mêmes rejets (Brevo les garde 7 jours).
 */
export const sinceBaseline = (now: Reputation, base?: Reputation | null): Reputation =>
  base ? { sent: now.sent - base.sent, bounced: Math.max(0, now.bounced - base.bounced), spam: Math.max(0, now.spam - base.spam) } : now;

/**
 * Ce qui abîme vraiment la réputation, compté une fois par adresse servie : les
 * rejets DÉFINITIFS (l'adresse n'existe pas) et les plaintes pour spam. Les envois
 * « bloqués » par Brevo (adresse déjà sur sa liste noire : rien n'est parti) et
 * les rejets temporaires (boîte pleine) n'en font pas partie — les compter
 * arrêterait une campagne saine (13 bloqués sur 130 envois la semaine du 03/12/2026).
 */
export function reputationCounts(events: { event: string; email: string }[], sentTo: string[]): { bounced: number; spam: number } {
  const served = new Set(sentTo.map((e) => e.toLowerCase()));
  const people = (name: string) => new Set(events.filter((e) => e.event === name && served.has(e.email.toLowerCase())).map((e) => e.email.toLowerCase())).size;
  return { bounced: people("hardBounces"), spam: people("spam") };
}

/** La raison d'arrêter la campagne, ou null pour continuer. */
export function pauseReason(stats: Reputation): string | null {
  if (stats.sent < PAUSE_MIN_SENT) return null;
  const pct = (n: number) => `${((n / stats.sent) * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
  if (stats.spam / stats.sent > MAX_SPAM_RATE) {
    return `${stats.spam} plainte${stats.spam > 1 ? "s" : ""} pour spam sur ${stats.sent} envois (${pct(stats.spam)}) : campagne arrêtée pour protéger l'adresse d'envoi.`;
  }
  if (stats.bounced / stats.sent > MAX_BOUNCE_RATE) {
    return `${stats.bounced} adresses inexistantes sur ${stats.sent} envois (${pct(stats.bounced)}) : la liste contient trop d'adresses invalides. Campagne arrêtée pour protéger l'adresse d'envoi.`;
  }
  return null;
}

/** Au-delà de ce poids, Gmail tronque l'e-mail (« Message tronqué ») — et masque le pied, donc la désinscription. */
export const GMAIL_CLIP_BYTES = 102 * 1024;
/** Le poids d'un e-mail HTML, en octets. */
export const htmlBytes = (html: string): number => new TextEncoder().encode(html).length;
