import { escape, V2 } from "@/core/lib/email-template";
import type { SceneKey } from "@/modules/marketing/lib/sequences";

/**
 * Style « Scène » des relances (16/12/2026) : une mise en scène par thème.
 *
 * Demandé parce que les relances « marketing » se ressemblaient toutes (cinq
 * paragraphes, une image décorative, un bouton tout en bas) : « change de design
 * selon le thème, c'est important ». Chaque scène dessine donc sa carte —
 * horloge, carnet, ticket, jauge, avis de recherche… — validée maquette par
 * maquette avec la direction.
 *
 * Ce qui reste en BASE et se modifie dans le support : le titre, les
 * paragraphes, la phrase qui reste, le bouton. Ce qui est dans le CODE : le
 * visuel du thème (scènes d'exemple : Karim, Paulo, le chantier Lilas…).
 *
 * Chaque scène place ses premiers paragraphes où la maquette les attend ; un
 * paragraphe en trop n'est jamais perdu : il s'affiche après le visuel.
 *
 * Tout est dessiné en HTML et styles en ligne, sans image : le message reste
 * lisible quand la messagerie bloque les images. Les textes reçus sont BRUTS et
 * échappés ici.
 */

export type SceneTexts = {
  title: string;
  paragraphs: string[];
  payoff: string;
  cta: string;
  url: string;
  /** Titre du message suivant dans l'ordre d'envoi de CE prospect. */
  nextTitle?: string;
};

const N = V2.nuit;
const C = V2.cobalt;
const CP = V2.cobaltPale;
const B = V2.brume;
const A = V2.ardoise;
const F = V2.filet;
const E = V2.etincelle;
const O = V2.ombre;
const EC = V2.encreCobalt;
const CR = V2.creme;
const SF = V2.succesFond;
const ST = V2.succesTexte;
const AF = V2.alerteFond;
const AT = V2.alerteTexte;
const FONT = V2.font;

/** Le point rouge final de la charte, sauf après un point d'interrogation. */
const h1 = (t: string, color: string = N, size = 30) =>
  `<h1 style="margin:0 0 12px;font-family:${FONT};font-size:${size}px;line-height:1.15;font-weight:700;color:${color};">${escape(t)}${
    /[?!]$/.test(t.trim()) ? "" : `<span style="color:${E};">.</span>`
  }</h1>`;
const eyebrow = (t: string, color: string = A) =>
  `<div style="font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:.08em;color:${color};margin-bottom:10px;">${t}</div>`;
const para = (t: string, color: string = A, extra = "") =>
  t ? `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.6;color:${color};${extra}">${escape(t)}</p>` : "";
const strong = (t: string) =>
  t ? `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.6;color:${N};font-weight:700;">${escape(t)}</p>` : "";
const pad = (html: string, p = "0 26px") => (html ? `<div style="padding:${p};">${html}</div>` : "");
const framed = (inner: string, extra = "") =>
  `<div style="border:1.5px solid ${N};border-radius:20px;box-shadow:6px 6px 0 ${O};${extra}">${inner}</div>`;

function ctaBlock(t: SceneTexts): string {
  const next = t.nextTitle?.trim();
  const line = next
    ? `Prochain e-mail : ${escape(next.charAt(0).toLowerCase() + next.slice(1))}${/[?!.]$/.test(next) ? "" : "."}`
    : "Une question ? Répondez simplement à cet e-mail.";
  return `<div style="padding:0 26px 26px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="${C}" align="center" style="border-radius:12px;background:${C};">
    <a href="${escape(t.url)}" style="display:block;padding:15px 22px;border-radius:12px;color:#ffffff;font-family:${FONT};font-size:16px;font-weight:600;line-height:1.2;text-decoration:none;text-align:center;">${escape(t.cta)} &rarr;</a>
  </td></tr></table>
  <p style="margin:16px 0 0;font-family:${FONT};font-size:14px;color:${A};text-align:center;">${line}</p>
</div>`;
}

/** Les paragraphes que la scène n'a pas placés, puis la phrase qui reste. */
const rest = (t: SceneTexts, used: number, payoff = true) =>
  pad(t.paragraphs.slice(used).map((x) => para(x)).join("") + (payoff ? strong(t.payoff) : ""));

// ── 1. Planning : l'horloge de 6h40 et la grille qui se corrige ──────────────
function planning(t: SceneTexts): string {
  const cell = (label: string, bg: string, color: string = N, border = "") =>
    `<td style="padding:6px;"><div style="background:${bg};${border}border-radius:8px;padding:8px 6px;font-family:${FONT};font-size:12px;font-weight:600;color:${color};text-align:center;">${label}</div></td>`;
  const who = (n: string) => `<td style="font-family:${FONT};font-size:12px;font-weight:700;padding-right:6px;">${n}</td>`;
  const grid = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
  <tr><td></td>${["Lun", "Mar", "Mer"].map((d) => `<td style="padding:4px 6px;font-family:${FONT};font-size:12px;font-weight:700;color:${A};text-align:center;">${d}</td>`).join("")}</tr>
  <tr>${who("Karim")}${cell("Absent", AF, AT)}${cell("Lilas", CP, EC)}${cell("Lilas", CP, EC)}</tr>
  <tr>${who("Paulo")}${cell("Lilas ✓", SF, ST, `border:2px solid ${ST};`)}${cell("Jaurès", CP, EC)}${cell("Jaurès", CP, EC)}</tr>
  <tr>${who("Sofiane")}${cell("Jaurès", CP, EC)}${cell("Jaurès", CP, EC)}${cell("Dépôt", B, A)}</tr></table>`;
  return `<div style="background:${N};padding:28px 26px 24px;border-radius:18px 18px 0 0;">
 ${eyebrow("LUNDI, 6H40", V2.lueur)}
 <div style="font-family:${FONT};font-size:64px;line-height:1;font-weight:700;color:#ffffff;letter-spacing:-1px;">6:40<span style="color:${E};">·</span></div>
 <div style="margin-top:14px;display:inline-block;padding:10px 14px;background:#ffffff;border-radius:12px;font-family:${FONT};font-size:14px;color:${N};">💬 <b>Karim</b> : « Je serai pas là aujourd'hui, désolé »</div>
</div>
<div style="padding:24px 26px 6px;">
 ${h1(t.title)}${para(t.paragraphs[0] ?? "")}
 ${framed(`${grid}<div style="margin:8px 6px 0;font-family:${FONT};font-size:12px;color:${A};">L'absence de Karim est déjà comptée ; Paulo reçoit son nouveau chantier.</div>`, "padding:14px 12px;margin:6px 0 18px;")}
</div>${rest(t, 1)}${ctaBlock(t)}`;
}

// ── 2. Pointage : le carnet contre le téléphone ──────────────────────────────
function pointage(t: SceneTexts): string {
  const days = ["Lun", "Mar", "Mer", "Jeu", "Ven"]
    .map((d) => `<td align="center" style="padding:3px;"><div style="background:${SF};border-radius:8px;padding:8px 0;font-family:${FONT};font-size:12px;font-weight:700;color:${ST};">${d}<br>✓</div></td>`)
    .join("");
  return `<div style="padding:26px 26px 8px;">${eyebrow("VENDREDI, 17H")}${h1(t.title)}${para(t.paragraphs[0] ?? "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
 <td width="50%" valign="top" style="padding:6px 6px 6px 26px;">
  <div style="background:${CR};border-radius:12px;padding:16px 14px;transform:rotate(-1.5deg);box-shadow:3px 3px 0 #e8d3b5;">
   <div style="font-family:${FONT};font-size:12px;font-weight:700;color:#9a5a12;letter-spacing:.06em;">LE CARNET</div>
   <div style="margin-top:10px;font-family:'Bradley Hand','Comic Sans MS',cursive;font-size:15px;line-height:2;color:#4a3a20;border-top:1px solid #e8d3b5;">Lun · 8h <s>30</s> ?<br>Mar · 7h30-17h<br>Mer · <span style="color:${AT};">???</span><br>Jeu · 9h (pluie)<br>Ven · total : <s>38</s> 41 ?</div>
  </div></td>
 <td width="50%" valign="top" style="padding:6px 26px 6px 6px;">
  <div style="background:${N};border-radius:20px;padding:12px;"><div style="background:#ffffff;border-radius:12px;padding:14px 12px;text-align:center;font-family:${FONT};">
   <div style="font-size:12px;color:${A};">Chantier Lilas</div>
   <div style="margin:10px 0;padding:12px;background:${C};border-radius:12px;color:#ffffff;font-size:15px;font-weight:700;">J'arrive · 7:28</div>
   <div style="font-size:12px;color:${ST};font-weight:700;">✓ Heures envoyées au bureau</div>
  </div></div></td>
</tr></table>
<div style="padding:18px 26px 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${days}</tr></table></div>
<div style="height:14px;"></div>${rest(t, 1)}${ctaBlock(t)}`;
}

// ── 3. Stock : le ticket du négoce, puis le trajet dépôt → chantier ──────────
function stock(t: SceneTexts): string {
  const stop = (icon: string, label: string, sub: string, bg: string, color: string) =>
    `<td align="center" valign="top" style="padding:4px;"><div style="background:${bg};border-radius:20px;padding:14px 6px;font-family:${FONT};"><div style="font-size:26px;">${icon}</div><div style="margin-top:4px;font-size:14px;font-weight:700;color:${color};">${label}</div><div style="font-size:12px;color:${A};">${sub}</div></div></td>`;
  const arrow = `<td width="18" align="center" style="font-family:${FONT};font-size:20px;color:${A};">→</td>`;
  const mono = "'Courier New',Courier,monospace";
  return `<div style="padding:26px 26px 6px;">${eyebrow("NOUVEAU · STOCK")}${h1(t.title)}${para(t.paragraphs[0] ?? "")}</div>
<div style="margin:4px 26px 18px;text-align:center;">
 <div style="display:inline-block;width:250px;background:#ffffff;border:1px dashed ${A};border-radius:4px;padding:16px 18px;transform:rotate(1.5deg);box-shadow:4px 4px 0 ${F};font-family:${mono};font-size:13px;color:${N};text-align:left;">
  <div style="text-align:center;font-weight:700;">NÉGOCE MATÉRIAUX</div>
  <div style="text-align:center;font-size:12px;color:${A};margin-bottom:8px;">mardi 7h52</div>
  Gaine ICTA 20 ×2<br>Vis 6×60 ×1 boîte<br>Chevilles ×1 sac
  <div style="margin-top:8px;border-top:1px dashed ${A};padding-top:6px;font-weight:700;color:${AT};">Déjà au dépôt : 3 rouleaux</div>
 </div>
</div>
<div style="padding:0 26px;">
 <div style="font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:.06em;color:${ST};margin-bottom:8px;">AVEC TIM, CHAQUE MOUVEMENT EST SUIVI</div>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${stop("🏬", "Dépôt", "3 rouleaux", CP, EC)}${arrow}${stop("🚐", "Camionnette", "sortie mardi", B, N)}${arrow}${stop("🏗️", "Chantier Lilas", "coût affecté", SF, ST)}</tr></table>
 ${framed(`<div style="font-family:${FONT};font-size:13px;font-weight:700;margin-bottom:6px;">Coût du matériel · Chantier Lilas</div><div style="font-family:${FONT};font-size:14px;line-height:1.7;color:${N};">Consommables, outillage, entretiens : <b>tout ce qui est sorti du dépôt pour ce chantier</b>, au même endroit.</div>`, "margin:16px 0 18px;padding:14px 16px;")}
</div>${rest(t, 1)}${ctaBlock(t)}`;
}

// ── 4. Messagerie : le groupe perso qui déborde, puis la conversation ────────
function messagerie(t: SceneTexts): string {
  const bubble = (html: string) =>
    `<div style="display:inline-block;max-width:80%;padding:10px 14px;background:#ffffff;border:1px solid ${F};border-radius:12px;font-family:${FONT};font-size:14px;">${html}</div>`;
  const tiles = (
    [
      ["🔒", "Sans numéro personnel", CP],
      ["👥", "Une conversation par chantier", B],
      ["💻", "Web et mobile", SF],
    ] as const
  )
    .map(([icon, label, bg]) => `<td width="33%" valign="top" style="padding:4px;"><div style="background:${bg};border-radius:20px;padding:14px 10px;text-align:center;font-family:${FONT};"><div style="font-size:22px;">${icon}</div><div style="margin-top:4px;font-size:13px;font-weight:700;">${label}</div></div></td>`)
    .join("");
  return `<div style="background:${N};padding:26px;border-radius:18px 18px 0 0;">
 ${eyebrow("NOUVEAU · MESSAGERIE", V2.lueur)}
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td valign="middle" style="font-family:${FONT};font-size:15px;color:#ffffff;line-height:1.5;">📱 <b>Groupe « Chantier Lilas »</b><br><span style="color:${V2.lueur};">sur les téléphones perso</span></td>
  <td align="right" valign="middle"><div style="display:inline-block;min-width:64px;padding:12px 10px;border-radius:20px;background:${E};color:#ffffff;font-family:${FONT};font-size:28px;font-weight:700;text-align:center;">312</div></td>
 </tr></table>
 <div style="margin-top:14px;font-family:${FONT};font-size:14px;color:${V2.lueur};line-height:1.8;">🥳 « Bon anniversaire Sofiane !! » · 🎂 · 👍 · 😂<br>⚽ « Vous avez vu le match ? »<br>📷 <i>Photo du réseau EP</i>… <span style="color:${E};font-weight:700;">quelque part là-dedans</span></div>
</div>
<div style="padding:24px 26px 6px;">
 ${h1(t.title)}${para(t.paragraphs[0] ?? "")}
 ${framed(`<div style="padding:12px 16px;border-bottom:1px solid ${F};font-family:${FONT};"><div style="font-size:14px;font-weight:700;">🏗️ Chantier Lilas</div><div style="font-size:12px;color:${A};">Conversation du chantier · 4 membres</div></div>
  <div style="padding:14px 16px;background:${B};">
   <div style="font-family:${FONT};font-size:12px;font-weight:700;color:${A};margin-bottom:4px;">Karim · Chef de chantier</div>
   <div>${bubble("Le réseau EP avant remblai 👇")}</div>
   <div style="margin-top:8px;"><div style="display:inline-block;width:230px;background:#ffffff;border:1px solid ${F};border-radius:12px;overflow:hidden;">
    <div style="height:120px;background:#8a7458;background-image:linear-gradient(135deg,#8a7458 0%,#a89070 45%,#6d5c48 100%);text-align:center;line-height:120px;font-family:${FONT};font-size:13px;color:#ffffff;font-weight:700;">📷 Réseau EP · tranchée</div>
    <div style="padding:8px 12px;font-family:${FONT};font-size:12px;color:${ST};font-weight:700;">✓ Ajoutée aux documents du chantier</div></div></div>
   <div style="text-align:right;margin-top:12px;"><div style="display:inline-block;padding:10px 14px;background:${N};color:#ffffff;border-radius:12px;font-family:${FONT};font-size:14px;">Parfait, merci !</div></div>
  </div>`, "overflow:hidden;margin:6px 0 18px;")}
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${tiles}</tr></table>
 <div style="height:14px;"></div>
</div>${rest(t, 1)}${ctaBlock(t)}`;
}

// ── 5. Feuille d'heures : le calendrier du mois, deux jours rendus ───────────
function feuillesHeures(t: SceneTexts): string {
  let rows = "";
  for (let w = 0; w < 35; w += 7) {
    rows += "<tr>";
    for (let d = 0; d < 7; d++) {
      const n = w + d + 1;
      const v = n <= 30 ? String(n) : "";
      const st =
        v === "29" || v === "30"
          ? `background:${AF};color:${AT};font-weight:700;text-decoration:line-through;`
          : v && d >= 5
            ? `color:${F};`
            : v
              ? `color:${N};`
              : "";
      rows += `<td align="center" style="padding:3px;"><div style="border-radius:8px;padding:7px 0;font-family:${FONT};font-size:13px;${st}">${v}</div></td>`;
    }
    rows += "</tr>";
  }
  const head = "LMMJVSD".split("").map((x) => `<td align="center" style="font-family:${FONT};font-size:12px;color:${A};font-weight:700;">${x}</td>`).join("");
  return `<div style="padding:26px 26px 4px;">${eyebrow("LA FIN DU MOIS")}${h1(t.title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
 <td valign="top" width="58%" style="padding:8px 8px 8px 26px;">${framed(`<div style="font-family:${FONT};font-size:13px;font-weight:700;margin:0 0 6px 4px;">Fin de mois</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${head}</tr>${rows}</table>`, "padding:12px;")}</td>
 <td valign="middle" style="padding:8px 26px 8px 10px;font-family:${FONT};">
  <div style="font-size:48px;font-weight:700;color:${AT};line-height:1;">2 jours</div>
  <div style="margin-top:8px;font-size:14px;line-height:1.5;color:${N};">${escape(t.paragraphs[0] ?? "")}</div></td>
</tr></table>
${t.paragraphs[1] ? `<div style="margin:10px 26px 18px;background:${SF};border-radius:20px;padding:18px;font-family:${FONT};">
 <div style="font-size:12px;font-weight:700;letter-spacing:.06em;color:${ST};">AVEC TIM</div>
 <div style="margin-top:6px;font-size:16px;line-height:1.5;color:${N};">${escape(t.paragraphs[1])}</div>
 <div style="margin-top:12px;display:inline-block;padding:9px 14px;background:#ffffff;border:1px solid ${F};border-radius:12px;font-size:14px;font-weight:600;">⬇ Export paie · prêt ✓</div>
</div>` : ""}${rest(t, 2)}${ctaBlock(t)}`;
}

// ── 6. Suivi de chantier : la jauge prévu / réel ─────────────────────────────
function suiviChantier(t: SceneTexts): string {
  const bar = (label: string, w: number, color: string, value: string) =>
    `<tr><td width="70" style="font-family:${FONT};font-size:13px;font-weight:700;padding:6px 0;">${label}</td><td style="padding:6px 0;"><div style="background:${B};border-radius:8px;"><div style="width:${w}%;background:${color};border-radius:8px;padding:8px 10px;font-family:${FONT};font-size:13px;font-weight:700;color:#ffffff;white-space:nowrap;">${value}</div></div></td></tr>`;
  const box = (bg: string, color: string, label: string, text: string) =>
    `<td width="50%" valign="top" style="padding:6px;"><div style="background:${bg};border-radius:20px;padding:16px;font-family:${FONT};"><div style="font-size:12px;font-weight:700;color:${color};letter-spacing:.06em;">${label}</div><div style="margin-top:6px;font-size:15px;line-height:1.45;color:${N};">${text}</div></div></td>`;
  return `<div style="padding:26px 26px 6px;">${eyebrow("CHANTIER JAURÈS")}${h1(t.title)}${para(t.paragraphs[0] ?? "")}</div>
<div style="margin:4px 26px 18px;">${framed(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${bar("Prévu", 75, C, "12 jours")}${bar("Réel", 100, AT, "16 jours")}</table>
 <div style="margin-top:12px;padding:10px 12px;background:${CR};border-radius:12px;font-family:${FONT};font-size:14px;line-height:1.5;">⚠️ <b>Jour 8</b> : avec Tim, l'écart était déjà visible. Il restait 4 jours pour agir.</div>`, "padding:16px 18px;")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:0 20px;"><tr>${box(AF, AT, "À LA FACTURE", "Un chantier terminé ne se rattrape pas.")}${box(SF, ST, "EN COURS", "Un chantier qui dérape, si.")}</tr></table>
<div style="height:16px;"></div>${rest(t, 1)}${ctaBlock(t)}`;
}

// ── 7. Engins : l'avis de recherche ──────────────────────────────────────────
function engins(t: SceneTexts): string {
  const row = (name: string, cells: string[]) =>
    `<tr><td style="font-family:${FONT};font-size:12px;font-weight:700;padding:4px 8px 4px 0;white-space:nowrap;">${name}</td>${cells.map((c) => `<td style="padding:3px;"><div style="height:24px;border-radius:6px;background:${c};"></div></td>`).join("")}</tr>`;
  return `<div style="padding:26px 26px 6px;">
 <div style="border:3px dashed ${N};border-radius:12px;background:${CR};padding:22px 18px;text-align:center;font-family:${FONT};">
  <div style="font-size:13px;font-weight:700;letter-spacing:.2em;color:${AT};">AVIS DE RECHERCHE</div>
  <div style="font-size:54px;line-height:1.2;margin:8px 0;">🚜</div>
  <div style="font-size:24px;font-weight:700;color:${N};">Mini-pelle 2,5 t</div>
  <div style="margin-top:6px;font-size:14px;color:${A};">Vue pour la dernière fois… dans un tableur que personne ne met à jour.</div>
 </div>
</div>
<div style="padding:18px 26px 4px;">
 ${h1(t.title, N, 26)}${para(t.paragraphs[0] ?? "")}
 ${framed(`<div style="font-family:${FONT};font-size:13px;font-weight:700;margin-bottom:8px;">Le planning des engins, avec Tim</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td></td>${["L", "M", "M", "J", "V"].map((d) => `<td align="center" style="font-family:${FONT};font-size:12px;color:${A};font-weight:700;">${d}</td>`).join("")}</tr>
  ${row("Mini-pelle", [C, C, SF, SF, SF])}${row("Nacelle", [B, EC, EC, EC, B])}${row("Camion benne", [EC, EC, EC, EC, EC])}</table>
  <div style="margin-top:10px;font-family:${FONT};font-size:13px;color:${ST};font-weight:700;">● Libre dès mercredi : réservez-la pour Jaurès, sans louer.</div>`, "padding:14px;margin:4px 0 18px;")}
</div>${rest(t, 1)}${ctaBlock(t)}`;
}

// ── 8. Documents : les classeurs contre la fiche ─────────────────────────────
function documents(t: SceneTexts): string {
  const folder = (bg: string, label: string) =>
    `<td align="center" style="padding:4px;"><div style="background:${bg};border-radius:8px 8px 4px 4px;padding:26px 4px 10px;font-family:${FONT};font-size:12px;font-weight:700;color:#ffffff;">${label}</div></td>`;
  const chip = (label: string, bg: string, color: string) =>
    `<div style="display:inline-block;margin:4px 4px 0 0;padding:6px 10px;background:${bg};border-radius:8px;font-family:${FONT};font-size:13px;font-weight:600;color:${color};">${label}</div>`;
  return `<div style="padding:26px 26px 4px;">${eyebrow("MARDI, 8H00 · « IL ME LE FAUT TOUT DE SUITE »")}${h1(t.title)}${para(t.paragraphs[0] ?? "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
 <td width="44%" valign="middle" style="padding:6px 6px 6px 26px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${folder("#9a5a12", "RH")}${folder(A, "2024")}${folder(EC, "Divers")}</tr></table>
  <div style="text-align:center;font-family:${FONT};font-size:13px;color:${AT};font-weight:700;margin-top:8px;">3 classeurs à ouvrir</div></td>
 <td width="12%" align="center" style="font-family:${FONT};font-size:26px;color:${A};">→</td>
 <td valign="middle" style="padding:6px 26px 6px 6px;">
  ${framed(`<div style="font-family:${FONT};font-size:15px;font-weight:700;">👷 Paulo Martins</div><div style="font-family:${FONT};font-size:12px;color:${A};margin-bottom:4px;">Chef d'équipe</div>${chip("✓ Contrat", SF, ST)}${chip("✓ Congés", SF, ST)}${chip("⚠ Visite médicale : bientôt", AF, AT)}`, "padding:14px;")}
  <div style="text-align:center;font-family:${FONT};font-size:13px;color:${ST};font-weight:700;margin-top:8px;">1 clic</div></td>
</tr></table>
${t.paragraphs[1] ? `<div style="margin:16px 26px 18px;padding:14px 16px;background:${CP};border-radius:20px;font-family:${FONT};font-size:15px;line-height:1.5;color:${N};">🔔 ${escape(t.paragraphs[1])}</div>` : `<div style="height:16px;"></div>`}${rest(t, 2)}${ctaBlock(t)}`;
}

// ── 9. Rentabilité : le classement des chantiers ─────────────────────────────
function rentabilite(t: SceneTexts): string {
  const row = (rank: string, name: string, planned: number, real: number, ok: boolean) => `<tr>
   <td style="padding:10px 0;border-top:1px solid ${F};font-family:${FONT};font-size:20px;font-weight:700;color:${rank === "1" ? E : A};width:34px;">${rank}</td>
   <td style="padding:10px 0;border-top:1px solid ${F};"><div style="font-family:${FONT};font-size:14px;font-weight:700;">${name}</div>
    <div style="margin-top:6px;background:${B};border-radius:6px;height:8px;"><div style="width:${planned}%;height:8px;border-radius:6px;background:${C};"></div></div>
    <div style="margin-top:4px;background:${B};border-radius:6px;height:8px;"><div style="width:${real}%;height:8px;border-radius:6px;background:${ok ? ST : AT};"></div></div></td>
   <td align="right" style="padding:10px 0 10px 10px;border-top:1px solid ${F};font-family:${FONT};font-size:13px;font-weight:700;color:${ok ? ST : AT};white-space:nowrap;">${ok ? "Rentable ✓" : "Heures dépassées"}</td></tr>`;
  const extra = t.paragraphs.slice(2).map((x) => para(x)).join("");
  return `<div style="background:${CP};padding:26px;border-radius:18px 18px 0 0;">${eyebrow("LE BILAN DE L'ANNÉE", EC)}${h1(t.title)}${para(t.paragraphs[0] ?? "", N, "margin:0;")}</div>
<div style="padding:20px 26px 6px;">
 ${framed(`<div style="font-family:${FONT};font-size:13px;font-weight:700;margin-bottom:2px;">Le classement de vos chantiers <span style="font-weight:400;color:${A};">· <span style="color:${C};">■</span> prévu <span style="color:${ST};">■</span> réel</span></div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${row("1", "Chantier Lilas", 80, 70, true)}${row("2", "Rénovation Gambetta", 60, 62, true)}${row("3", "Chantier Jaurès", 70, 96, false)}</table>`, "padding:12px 16px 4px;")}
 <div style="height:18px;"></div>${para(t.paragraphs[1] ?? "")}${extra}
 ${t.payoff ? `<div style="margin:0 0 18px;padding:14px;background:${N};border-radius:12px;color:#ffffff;font-family:${FONT};font-size:17px;font-weight:700;text-align:center;">${escape(t.payoff)}</div>` : ""}
</div>${ctaBlock(t)}`;
}

const SCENES: Record<SceneKey, (t: SceneTexts) => string> = {
  planning,
  pointage,
  stock,
  messagerie,
  "feuilles-heures": feuillesHeures,
  "suivi-chantier": suiviChantier,
  engins,
  documents,
  rentabilite,
};

/** Propre à l'objet : `in` accepterait aussi « constructor » ou « toString », hérités. */
const isSceneKey = (v: unknown): v is SceneKey => typeof v === "string" && Object.hasOwn(SCENES, v);

/** Le contenu de la carte pour une scène, ou `null` si la scène est inconnue. */
export function renderScene(scene: unknown, texts: SceneTexts): string | null {
  return isSceneKey(scene) ? SCENES[scene](texts) : null;
}

/**
 * Le titre du message qui suit `currentKey` dans l'ordre d'envoi donné (celui
 * du prospect, qui peut différer de l'ordre du modèle : un besoin coché fait
 * remonter un message). Les messages déjà envoyés ou sautés ne comptent pas.
 */
export function nextMessageTitle(
  order: { key?: string | null; sentAt?: unknown; skipped?: unknown }[],
  currentKey: string,
  messages: { key?: string | null; title?: string | null; active?: boolean | null }[],
): string | undefined {
  const i = order.findIndex((m) => m.key === currentKey);
  if (i < 0) return undefined;
  for (const m of order.slice(i + 1)) {
    if (m.skipped) continue;
    const doc = messages.find((x) => x.key === m.key);
    const title = doc?.title?.trim();
    if (doc && doc.active !== false && title) return title;
  }
  return undefined;
}
