import { COMPANY_ADDRESS, FONT, LOGO_URL, escape } from "@/core/lib/email-template";
import { personalize } from "@/modules/marketing/lib/mass-email";

import { radiusPx, type Align, type Block, type Design, type RadiusKey, type Theme } from "./types";

/**
 * Le moteur des designs d'e-mail : un bloc → du HTML d'e-mail (tableaux et
 * styles en ligne, ce que Gmail, Outlook et Apple Mail savent afficher).
 *
 * LE MÊME rendu sert au canevas de l'éditeur (`renderBlock`, bloc par bloc), à
 * l'aperçu et à l'envoi (`renderDesign`) : ce qu'on voit en éditant est ce qui
 * part. Tout texte saisi est échappé avant d'être mis en forme.
 */

const GREY = "#6b7080";
const SOFT = "#a0a5b1";
const LINE = "#eef0f4";
const F = `font-family:${FONT};`;
/** La mention légale du pied, la même que celle des autres e-mails du support (adresse réglable par variable d'environnement). */
export const FOOTER_ADDRESS = `TIM Management · ${COMPANY_ADDRESS}`;

/** Un lien sûr : http(s) ou mailto seulement, sans guillemet ni chevron, sinon rien. */
const safeUrl = (u?: string | null): string | null => {
  const s = (u ?? "").trim();
  return /^(https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+)$/i.test(s) && !/^https?:\/\/$/i.test(s) ? s : null;
};

/** [libellé](url) — l'url peut contenir une paire de parenthèses (pages Wikipédia…). */
const MD_LINK = /\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;
/** L'url d'un lien markdown telle que saisie, avant l'échappement du texte. */
const unescapeUrl = (u: string) => u.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * Texte saisi → HTML : échappé, puis **gras**, [lien](url) et retours à la ligne.
 * `links: false` pour un texte qui est déjà DANS un lien (libellé de bouton) :
 * un lien n'en contient jamais un autre, on garde le libellé.
 */
export function inline(text: string, ctx: { firstName: string | null; linkColor: string; links?: boolean }): string {
  return escape(personalize(text ?? "", ctx.firstName))
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(MD_LINK, (whole, label: string, url: string) => {
      const href = ctx.links === false ? null : safeUrl(unescapeUrl(url));
      return href ? `<a href="${escape(href)}" style="color:${ctx.linkColor};font-weight:700;text-decoration:underline;">${label}</a>` : label;
    })
    .replace(/\n/g, "<br>");
}

const pill = (t: string, bg: string, fg: string, radius: string) =>
  `<span style="display:inline-block;white-space:nowrap;padding:5px 10px;border-radius:${radius};background:${bg};${F}font-size:11px;font-weight:700;letter-spacing:0.01em;color:${fg};">${t}</span>`;

const button = (label: string, url: string | null, bg: string, radius: string, align: Align = "left", outline = false) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" ${align === "center" ? 'align="center" style="margin:0 auto;"' : ""}><tr><td style="border-radius:${radius};${outline ? `border:2px solid ${bg};` : `background:${bg};`}">
     <a href="${escape(url ?? "#")}" style="display:inline-block;padding:${outline ? "10px 18px" : "12px 20px"};${F}font-size:13px;font-weight:700;color:${outline ? bg : "#ffffff"};text-decoration:none;">${label} &nbsp;→</a>
   </td></tr></table>`;

/** L'espacement horizontal commun : les blocs « panneau » débordent un peu plus que le texte. */
const pad = (top: number, bottom: number, side = 32) => `padding:${top}px ${side}px ${bottom}px;`;

/**
 * `editor` : le canevas de l'éditeur. Lui seul montre ce qui reste à remplir
 * (image à ajouter, photo, bouton sans lien) ; l'e-mail envoyé n'en garde rien.
 */
type Ctx = { theme: Theme; firstName: string | null; editor?: boolean };

/** Un bloc, tel qu'il s'affiche dans l'e-mail (une cellule de la carte blanche). */
export function renderBlock(block: Block, ctx: Ctx): string {
  const { theme, editor = false } = ctx;
  // L'arrondi de chaque type d'élément, défini une fois dans le style.
  const px = (key: RadiusKey, ratio = 1) => Math.round(radiusPx(theme.radii, key) * ratio);
  const rad = (key: RadiusKey, ratio = 1) => `${px(key, ratio)}px`;
  const t = (s: string) => inline(s, { firstName: ctx.firstName, linkColor: theme.accent });
  /** Un libellé placé dans un lien : mis en forme, sans lien imbriqué. */
  const tl = (s: string) => inline(s, { firstName: ctx.firstName, linkColor: theme.accent, links: false });
  /** Un bouton : sans lien valide, il ne part pas (l'éditeur le montre, pour qu'on le complète). */
  const cta = (label: string, url: string, bg: string, align: Align = "left", outline = false) => {
    const href = safeUrl(url);
    return label.trim() && (href || editor) ? button(tl(label), href, bg, rad("button"), align, outline) : "";
  };
  const ta = (a: Align) => `text-align:${a};`;

  switch (block.type) {
    case "header": {
      // « Le mien » : le logo propre à cet en-tête, sinon le logo de marque du style.
      const logoSrc = block.logo === "custom" ? (safeUrl(block.logoUrl) ?? safeUrl(theme.logoUrl)) : block.logo === "tim" ? LOGO_URL : null;
      const h = { small: 20, medium: 26, large: 36 }[block.logoSize];
      const logo = logoSrc ? `<img src="${escape(logoSrc)}" alt="Logo" height="${h}" style="display:${block.layout === "center" ? "inline-block" : "block"};height:${h}px;width:auto;border:0;">` : "";
      const photoSrc = safeUrl(block.photoUrl);
      const p = { small: 40, medium: 56, large: 80 }[block.photoSize];
      const photoWidth = block.photoShape === "round" ? p : Math.round(p * 1.6);
      const right =
        block.right === "text" && block.note.trim()
          ? `<span style="${F}font-size:11px;font-weight:600;color:${SOFT};">${t(block.note)}</span>`
          : block.right === "photo" && photoSrc
            ? `<img src="${escape(photoSrc)}" alt="" width="${photoWidth}" height="${p}" style="display:inline-block;width:${photoWidth}px;height:${p}px;object-fit:cover;border:0;border-radius:${block.photoShape === "round" ? "50%" : rad("image")};">`
            : block.right === "button" && block.buttonLabel.trim() && (safeUrl(block.buttonUrl) || editor)
              ? `<a href="${escape(safeUrl(block.buttonUrl) ?? "#")}" style="display:inline-block;padding:7px 12px;border:1.5px solid ${theme.dark};border-radius:${rad("button")};${F}font-size:12px;font-weight:700;color:${theme.dark};text-decoration:none;">${tl(block.buttonLabel)}</a>`
              : block.right === "photo" && editor
                ? `<span style="display:inline-block;width:${p}px;height:${p}px;border-radius:50%;background:#eef0f4;${F}font-size:10px;line-height:${p}px;text-align:center;color:${SOFT};">photo</span>`
                : "";
      const inner =
        block.layout === "center"
          ? `<div style="text-align:center;">${logo}${right ? `<div style="margin-top:${logo ? 10 : 0}px;">${right}</div>` : ""}</div>`
          : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td valign="middle">${logo}</td>
              <td align="right" valign="middle">${right}</td>
            </tr></table>`;
      const tinted = block.tint.toLowerCase() !== "#ffffff";
      return tinted
        ? `<div style="${pad(12, 4, 20)}"><div style="padding:16px 18px;border-radius:${rad("panel")};background:${block.tint};">${inner}</div></div>`
        : `<div style="${pad(22, 16)}">${inner}</div>`;
    }

    case "hero": {
      const img = safeUrl(block.imageUrl);
      return `<div style="${pad(6, 8, 20)}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:${rad("panel")};background:${block.tint};border-collapse:separate;"><tr><td class="m-block m-hero" valign="middle" style="padding:32px 28px 28px;${ta(block.align)}">
        ${block.pill.trim() ? pill(t(block.pill), "#ffffff", theme.accent, rad("pill")) : ""}
        <h1 style="margin:${block.pill.trim() ? "16px" : "0"} 0 10px;${F}font-size:30px;line-height:1.1;letter-spacing:-0.025em;font-weight:800;color:${theme.dark};">${t(block.title)}</h1>
        ${block.text.trim() ? `<p style="margin:0 0 20px;${F}font-size:14px;line-height:1.55;color:${GREY};">${t(block.text)}</p>` : ""}
        ${cta(block.buttonLabel, block.buttonUrl, theme.dark, block.align)}
        ${img && block.imagePosition !== "right" ? `<img src="${escape(img)}" alt="" width="496" style="display:block;width:100%;max-width:496px;height:auto;margin:24px ${block.align === "center" ? "auto" : "0"} 0;border:0;border-radius:${rad("image")};">` : ""}
      </td>
      ${img && block.imagePosition === "right" ? `<td class="m-block m-img" width="42%" valign="middle" style="padding:20px 20px 20px 0;"><img src="${escape(img)}" alt="" width="210" style="display:block;width:100%;max-width:210px;height:auto;border:0;border-radius:${rad("image")};"></td>` : ""}
      </tr></table></div>`;
    }

    case "heading":
      return `<div style="${pad(38, 8)}${ta(block.align)}">
        ${block.eyebrow.trim() ? `<p style="margin:0 0 6px;${F}font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:${theme.accent};">${t(block.eyebrow)}</p>` : ""}
        <h2 style="margin:0;${F}font-size:20px;line-height:1.25;letter-spacing:-0.01em;font-weight:800;color:${theme.dark};">${t(block.title)}</h2>
      </div>`;

    case "text": {
      const size = { small: "12.5px", normal: "14px", large: "16px" }[block.size];
      return `<div style="${pad(18, 6)}${ta(block.align)}${F}font-size:${size};line-height:1.6;color:${block.size === "small" ? GREY : "#3d404a"};">${t(block.text)}</div>`;
    }

    case "image": {
      const src = safeUrl(block.url);
      const width = Math.round((536 * block.width) / 100);
      const img = src
        ? `<img src="${escape(src)}" alt="${escape(block.alt)}" width="${width}" style="display:block;width:${block.width}%;max-width:${width}px;height:auto;border:0;${block.rounded ? `border-radius:${rad("image")};` : ""}${block.align === "center" ? "margin:0 auto;" : ""}">`
        : editor
          ? `<div style="padding:40px 20px;border:2px dashed #d3d6e2;border-radius:${rad("image")};background:#f8f9fb;text-align:center;${F}font-size:13px;color:${SOFT};">🖼️ Ajoutez une image dans les réglages du bloc</div>`
          : "";
      if (!img) return "";
      const link = safeUrl(block.link);
      return `<div style="${pad(22, 8)}">${link && src ? `<a href="${escape(link)}">${img}</a>` : img}</div>`;
    }

    case "button": {
      const bg = block.style === "accent" ? theme.accent : theme.dark;
      const b = cta(block.label, block.url, bg, block.align, block.style === "outline");
      return b ? `<div style="${pad(22, 8)}${ta(block.align)}">${b}</div>` : "";
    }

    case "tiles": {
      const tiles = block.tiles.slice(0, 3);
      if (!tiles.length) return "";
      const w = Math.floor(100 / Math.max(1, tiles.length));
      return `<div style="${pad(22, 8, 26)}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        ${tiles
          .map(
            (x) => `<td class="m-col" width="${w}%" valign="top" style="padding:0 6px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:${rad("tile")};background:${x.color};border-collapse:separate;"><tr><td style="padding:16px 14px;">
            <div style="font-size:20px;line-height:1;">${escape(x.icon)}</div>
            <p style="margin:10px 0 3px;${F}font-size:13px;font-weight:800;color:${theme.dark};">${t(x.title)}</p>
            <p style="margin:0;${F}font-size:12px;line-height:1.45;color:${GREY};">${t(x.text)}</p>
          </td></tr></table>
        </td>`,
          )
          .join("")}
      </tr></table></div>`;
    }

    case "cards":
      if (!block.cards.length) return "";
      return `<div style="${pad(22, 8, 26)}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        ${block.cards
          .slice(0, 2)
          .map((c) => {
            const more = safeUrl(c.linkUrl);
            return `<td class="m-col" width="50%" valign="top" style="padding:0 6px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:${rad("tile")};border:1px solid ${LINE};border-collapse:separate;"><tr><td style="padding:16px;">
            ${pill(t(c.tag), c.tint, c.color, rad("pill"))}
            <div style="height:10px;"></div>
            ${c.items
              .filter((i) => i.text.trim())
              .map((i) => {
                const href = safeUrl(i.url);
                return `<p style="margin:0 0 7px;${F}font-size:12.5px;line-height:1.4;color:${theme.dark};"><span style="color:${c.color};font-weight:800;">✓</span>&nbsp; ${href ? `<a href="${escape(href)}" style="color:${theme.dark};text-decoration:none;">${tl(i.text)}</a>` : t(i.text)}</p>`;
              })
              .join("")}
            ${more && c.linkLabel.trim() ? `<a href="${escape(more)}" style="display:inline-block;margin-top:4px;${F}font-size:12px;font-weight:700;color:${c.color};text-decoration:none;">${tl(c.linkLabel)} →</a>` : ""}
          </td></tr></table>
        </td>`;
          })
          .join("")}
      </tr></table></div>`;

    case "steps": {
      const steps = block.steps.filter((s) => s.trim()).slice(0, 4);
      if (!steps.length) return "";
      const w = Math.floor(100 / Math.max(1, steps.length));
      const size = { small: 12, medium: 18, large: 26 }[block.numberSize];
      // La couleur choisie pour les numéros (vérifiée à la relecture du design), sinon l'accent du style.
      const color = block.numberColor || theme.accent;
      const label = (i: number) => (block.numberFormat === "plain" ? String(i + 1) : `0${i + 1}`);
      // Le numéro : texte coloré, pastille pleine ou cercle tracé — la pastille suit l'arrondi des pastilles.
      const number = (i: number) => {
        if (block.numberStyle === "text") return `<span style="${F}font-size:${size}px;line-height:1;font-weight:800;color:${color};">${label(i)}</span>`;
        const d = Math.round(size * 1.9);
        const filled = block.numberStyle === "filled";
        return `<span style="display:inline-block;width:${d}px;height:${d}px;border-radius:${Math.min(px("pill"), d)}px;${filled ? `background:${color};` : `border:2px solid ${color};`}${F}font-size:${size}px;font-weight:800;line-height:${filled ? d : d - 4}px;text-align:center;color:${filled ? "#ffffff" : color};">${label(i)}</span>`;
      };
      return `<div style="${pad(22, 8)}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:${rad("tile")};background:${block.tint};border-collapse:separate;"><tr>
        ${steps
          .map(
            (s, i) => `<td width="${w}%" valign="top" style="padding:14px 12px;${i && block.dividers ? `border-left:1px solid ${LINE};` : ""}">
          ${number(i)}
          <p style="margin:${block.numberStyle === "text" ? 4 : 8}px 0 0;${F}font-size:12px;line-height:1.4;color:${theme.dark};">${t(s)}</p>
        </td>`,
          )
          .join("")}
      </tr></table></div>`;
    }

    case "chat": {
      // Une bulle : coins arrondis, sauf celui qui « pointe » vers son auteur.
      const bubbleRadius = (mine: boolean) =>
        mine ? `${rad("bubble")} ${rad("bubble")} ${rad("bubble", 0.3)} ${rad("bubble")}` : `${rad("bubble")} ${rad("bubble")} ${rad("bubble")} ${rad("bubble", 0.3)}`;
      const bubble = (m: (typeof block.messages)[number]) => `<tr><td align="${m.mine ? "right" : "left"}" style="padding:4px 0;">
          ${m.who.trim() && !m.mine ? `<div style="${F}font-size:10px;font-weight:700;color:${SOFT};margin:0 0 3px 4px;">${t(m.who)}</div>` : ""}
          <table role="presentation" cellpadding="0" cellspacing="0" ${m.mine ? 'align="right"' : ""}><tr><td style="max-width:250px;padding:8px 12px;border-radius:${bubbleRadius(m.mine)};background:${m.mine ? theme.accent : "#f2f3f7"};${F}font-size:12.5px;line-height:1.45;color:${m.mine ? "#ffffff" : theme.dark};">
            ${t(m.text)}
            ${m.file?.trim() ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:6px;"><tr><td style="padding:6px 9px;border-radius:${rad("bubble", 0.6)};background:#ffffff;${F}font-size:11.5px;color:${theme.dark};">📄&nbsp; <strong>${escape(m.file)}</strong></td></tr></table>` : ""}
          </td></tr></table>
        </td></tr>`;
      // « En train d'écrire » : une bulle grise à trois points (texte, pas d'animation : les messageries n'en jouent pas).
      const typing = block.typing
        ? `<tr><td align="left" style="padding:4px 0;">
            ${block.typingWho.trim() ? `<div style="${F}font-size:10px;font-weight:700;color:${SOFT};margin:0 0 3px 4px;">${t(block.typingWho)}</div>` : ""}
            <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding:6px 14px 8px;border-radius:${bubbleRadius(false)};background:#f2f3f7;${F}font-size:18px;line-height:1;letter-spacing:3px;color:#9aa0ab;">•••</td></tr></table>
          </td></tr>`
        : "";
      return `<div style="${pad(22, 8)}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:${rad("tile")};background:#ffffff;border:1px solid ${LINE};border-collapse:separate;box-shadow:0 16px 36px -20px rgba(34,36,44,.4);">
        <tr><td style="padding:12px 16px;border-bottom:1px solid ${LINE};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td width="38"><div style="width:30px;height:30px;border-radius:${rad("bubble", 0.65)};background:#ffe3e6;text-align:center;line-height:30px;font-size:15px;">${escape(block.icon)}</div></td>
          <td><div style="${F}font-size:13px;font-weight:800;color:${theme.dark};">${t(block.title)}</div><div style="${F}font-size:11px;color:${SOFT};">${t(block.subtitle)}</div></td>
          ${block.status.trim() ? `<td align="right">${pill(t(block.status), block.statusTint, block.statusColor, rad("pill"))}</td>` : ""}
        </tr></table></td></tr>
        <tr><td style="padding:12px 16px 16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${block.messages.map(bubble).join("")}${typing}</table></td></tr>
      </table></div>`;
    }

    case "cta": {
      const action = cta(block.buttonLabel, block.buttonUrl, theme.accent);
      return `<div style="${pad(34, 8, 20)}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:${rad("panel")};background:${theme.dark};border-collapse:separate;"><tr>
        <td class="m-block" style="padding:24px 26px;">
          <p style="margin:0 0 4px;${F}font-size:17px;font-weight:800;color:#ffffff;">${t(block.title)}</p>
          ${block.text.trim() ? `<p style="margin:0;${F}font-size:12.5px;color:#b9bdca;">${t(block.text)}</p>` : ""}
        </td>
        ${action ? `<td class="m-block m-left" align="right" style="padding:24px 26px 24px 0;">${action}</td>` : ""}
      </tr></table></div>`;
    }

    case "divider":
      return `<div style="${pad(block.space === "large" ? 22 : 8, block.space === "large" ? 22 : 8)}">${block.line ? `<div style="height:1px;background:${LINE};"></div>` : ""}</div>`;

    case "signature":
      return `<div style="${pad(30, 6)}${F}font-size:12.5px;line-height:1.6;color:${GREY};">${t(block.text)}</div>`;
  }
}

/** Le texte brut d'un bloc, pour la version texte de l'e-mail. */
function blockText(block: Block, firstName: string | null): string {
  const p = (s: string) =>
    personalize(s ?? "", firstName)
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(MD_LINK, "$1 : $2")
      .trim();
  const link = (label: string, url: string) => (safeUrl(url) && label.trim() ? `${p(label)} : ${url.trim()}` : "");
  switch (block.type) {
    case "header":
      return "";
    case "hero":
      return [p(block.title).replace(/\n/g, " "), p(block.text), link(block.buttonLabel, block.buttonUrl)].filter(Boolean).join("\n\n");
    case "heading":
      return p(block.title).toUpperCase();
    case "text":
    case "signature":
      return p(block.text);
    case "image":
      return block.alt.trim() ? `[${block.alt.trim()}]` : "";
    case "button":
      return link(block.label, block.url);
    case "tiles":
      return block.tiles.map((x) => `- ${p(x.title)} : ${p(x.text)}`).join("\n");
    case "cards":
      return block.cards
        .map((c) => [p(c.tag), ...c.items.filter((i) => i.text.trim()).map((i) => `- ${p(i.text)}${safeUrl(i.url) ? ` (${i.url!.trim()})` : ""}`), link(c.linkLabel, c.linkUrl)].filter(Boolean).join("\n"))
        .join("\n\n");
    case "steps":
      return block.steps.filter((s) => s.trim()).map((s, i) => `${i + 1}. ${p(s)}`).join("\n");
    case "chat":
      return "";
    case "cta":
      return [p(block.title), p(block.text), link(block.buttonLabel, block.buttonUrl)].filter(Boolean).join("\n");
    case "divider":
      return "";
  }
}

/**
 * Sur un téléphone (03/12/2026) : les colonnes côte à côte (tuiles, deux cartes,
 * image à droite de l'accroche, bandeau final) passent l'une sous l'autre, et les
 * marges se resserrent. Apple Mail, Gmail et Outlook mobile appliquent ces
 * règles ; une messagerie qui les ignore garde la mise en page d'ordinateur.
 *
 * Une seule source : l'e-mail les place dans un @media, le canevas mobile de
 * l'éditeur les préfixe de son conteneur.
 */
export const mobileRules = (prefix = ""): string =>
  [
    ".m-col { display: block !important; width: 100% !important; box-sizing: border-box; padding: 0 0 12px !important; }",
    ".m-block { display: block !important; width: 100% !important; box-sizing: border-box; }",
    ".m-hero { padding: 26px 22px 24px !important; }",
    ".m-hero h1 { font-size: 26px !important; }",
    ".m-img { padding: 0 22px 22px !important; }",
    ".m-left { text-align: left !important; padding: 0 26px 24px !important; }",
  ]
    .map((rule) => (prefix ? `${prefix} ${rule}` : rule))
    .join("\n");

const MOBILE_CSS = `<style>
@media only screen and (max-width: 480px) {
${mobileRules()}
}
</style>`;

/** Le bas de l'e-mail, hors de la carte : obligatoire pour une campagne (adresse et désinscription). */
const footer = (recipientEmail: string | null, unsubscribeUrl: string | null) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;"><tr><td align="center" style="padding:18px 20px 6px;${F}font-size:11px;line-height:1.7;color:${SOFT};">
    ${escape(FOOTER_ADDRESS)}${unsubscribeUrl ? ` · <a href="${escape(unsubscribeUrl)}" style="color:${SOFT};text-decoration:underline;">Se désabonner</a>` : ""}
    ${recipientEmail ? `<br>Cet e-mail a été envoyé à ${escape(recipientEmail)}` : ""}
  </td></tr></table>`;

/** L'e-mail entier, tel qu'il part chez UNE personne. */
export function renderDesign(
  design: Design,
  opts: { subject: string; preheader?: string | null; firstName: string | null; recipientEmail?: string | null; unsubscribeUrl?: string | null },
): { subject: string; html: string; text: string } {
  const ctx: Ctx = { theme: design.theme, firstName: opts.firstName };
  const rows = design.blocks.map((b) => `<tr><td style="padding:0;">${renderBlock(b, ctx)}</td></tr>`).join("");
  const subject = personalize(opts.subject ?? "", opts.firstName).trim();
  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(subject)}</title>${MOBILE_CSS}</head>
<body style="margin:0;padding:0;background:${design.theme.background};">
<span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;mso-hide:all;">${escape(personalize(opts.preheader ?? "", opts.firstName))}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${design.theme.background};"><tr><td align="center" style="padding:28px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:${radiusPx(design.theme.radii, "card")}px;">
    ${rows}
    <tr><td style="height:26px;line-height:26px;font-size:0;">&nbsp;</td></tr>
  </table>
  ${footer(opts.recipientEmail ?? null, opts.unsubscribeUrl ?? null)}
</td></tr></table>
</body></html>`;
  const text = [
    ...design.blocks.map((b) => blockText(b, opts.firstName)).filter(Boolean),
    "--",
    FOOTER_ADDRESS,
    opts.unsubscribeUrl ? `Se désabonner : ${opts.unsubscribeUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { subject, html, text };
}
