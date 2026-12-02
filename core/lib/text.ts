/**
 * L'essentiel d'un long texte : sa première phrase, coupée à `max` caractères.
 * L'écran montre ça d'abord ; le texte entier reste à un clic.
 *
 * `minFirst` : une première phrase plus courte que ça ne suffit pas à dire
 * l'essentiel (« Fait. »), on garde alors le texte (coupé). 0 : toujours la
 * première phrase. Le texte doit être déjà sans mise en forme.
 */
export function firstSentence(text: string | null | undefined, max = 170, minFirst = 20): string | null {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const m = /^(.+?[.!?…])(\s|$)/.exec(t);
  const first = m && m[1].length >= minFirst ? m[1] : t;
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
}
