import { escape } from "@/core/lib/email-template";

/**
 * La mise en forme d'un texte saisi dans un e-mail, la même partout (03/12/2026) :
 * le message libre de l'e-mail de masse et les blocs des designs. Échappé, puis
 * **gras**, [lien](url) et retours à la ligne. Les liens ne sont gardés que s'ils
 * sont sûrs (http, https, mailto). Pur, sans dépendance au reste du module : le
 * prénom se remplace AVANT (personalize).
 */

/** Un lien sûr : http(s) ou mailto seulement, sans guillemet ni chevron, sinon rien. */
export const safeUrl = (u?: string | null): string | null => {
  const s = (u ?? "").trim();
  return /^(https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+)$/i.test(s) && !/^https?:\/\/$/i.test(s) ? s : null;
};

/** [libellé](url) — l'url peut contenir une paire de parenthèses (pages Wikipédia…). */
export const MD_LINK = /\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;

/** L'url d'un lien markdown telle que saisie, avant l'échappement du texte. */
const unescapeUrl = (u: string) => u.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * Texte → HTML. `links: false` pour un texte qui est déjà DANS un lien (libellé
 * de bouton) : un lien n'en contient jamais un autre, on garde le libellé.
 */
export function inline(text: string, ctx: { linkColor: string; links?: boolean }): string {
  return escape(text ?? "")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(MD_LINK, (whole, label: string, url: string) => {
      const href = ctx.links === false ? null : safeUrl(unescapeUrl(url));
      return href ? `<a href="${escape(href)}" style="color:${ctx.linkColor};font-weight:700;text-decoration:underline;">${label}</a>` : label;
    })
    .replace(/\n/g, "<br>");
}
