/**
 * Charte des e-mails transactionnels TIM — HTML « email-safe » (styles inline,
 * tables), utilisable par tous les modules.
 *
 * `shell()` : en-tête lavande + bandeau titré + corps + encadré « Besoin d'aide ? »
 * + réseaux sociaux + pied de page foncé. C'est l'habillage des messages
 * adressés aux CLIENTS et aux PARTENAIRES.
 *
 * `teamShell()` : la charte ÉQUIPE — partenaires et TIM. Barre marine, pastille
 * de destinataire, liseré de couleur, fiche de faits, un bouton. Ni réseaux
 * sociaux, ni encadré d'aide, ni logo : ce sont des messages de travail, et ils
 * doivent se reconnaître d'un coup d'œil comme tels — jamais confondus avec ce
 * que reçoit un client. `internalNotice()` en est le raccourci pour les alertes
 * TIM (faits + message + lien).
 *
 * ⚠️ Rien ici ne dépend d'un module métier : ni ticket, ni parcours. Les
 * gabarits spécifiques vivent dans leur module et appellent ces briques.
 */

/**
 * Charte V2 du site (en ligne depuis le 11/12/2026, relevée par Claude Vitrine le 16/12/2026).
 * Le cobalt signale ce qui se clique ; l'étincelle (rouge) ponctue et ne se clique jamais.
 * Rayons : 8 (étiquette), 12 (bouton, image), 20 (carte, encadré) — jamais de pilule.
 */
export const V2 = {
  nuit: "#0a1230",
  cobalt: "#1f4fe0",
  cobaltFonce: "#1a43c4",
  cobaltPale: "#e2e9ff",
  brume: "#f5f7ff",
  ardoise: "#555c78",
  filet: "#d6dcf0",
  etincelle: "#e0303d",
  ombre: "#bfcdfa",
  encreCobalt: "#1838b0",
  lueur: "#b4bcd8",
  creme: "#fff1de",
  succesFond: "#e3f4ea",
  succesTexte: "#17603a",
  alerteFond: "#fde7e9",
  alerteTexte: "#b4232e",
  font: "'DM Sans',Arial,Helvetica,sans-serif",
  serif: "'Instrument Serif',Georgia,'Times New Roman',serif",
} as const;
const FONTS_LINK = `<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600;700&family=Instrument+Serif:ital@1&display=swap" rel="stylesheet">`;

/** Ancienne charte : gabarits marketing, sobre et équipe, jusqu'à leur lot. */
export const BRAND = "#fe5464"; // rouge TIM (liens/accents)
export const INK = "#22242c";
/**
 * Texte courant. NOIR, comme les titres : du gris sur blanc se lit mal, et rien
 * ne justifie de rendre moins lisible le contenu même du message. `MUTED` reste
 * réservé au vraiment secondaire — mentions de pied, adresses, dates.
 */
export const BODY = "#22242c";
export const MUTED = "#8a8f98";
export const BORDER = "#e6e8ef";
export const OUTER = "#eef0f7"; // fond général
const NAVY = "#2b3150"; // pied de page foncé
export const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://support.tim-management.co";

/**
 * Lien vers un écran du back-office, depuis un e-mail.
 *
 * Partagé : chaque module qui le redéfinissait repartait de la même variable
 * d'environnement, avec sa propre valeur de repli — trois copies, trois
 * occasions de diverger le jour où le domaine change.
 */
export const adminUrl = (path: string): string => `${SITE_URL.replace(/\/$/, "")}/admin${path}`;
const REPLY_ENABLED = Boolean(process.env.REPLY_DOMAIN);

export const LOGO_URL =
  process.env.EMAIL_LOGO_URL ||
  "https://ytlg8jezeqmgptjq.public.blob.vercel-storage.com/email/logo-tim-support.png";

/** Logos V2 (PNG 360 px, affichés à 168 et 132 px) : avec le nom, sur fond clair et en blanc sur fond nuit. */
export const LOGO_V2_URL = process.env.EMAIL_LOGO_V2_URL || "https://ytlg8jezeqmgptjq.public.blob.vercel-storage.com/email/tim-logo-nom-360.png";
export const LOGO_V2_WHITE_URL = process.env.EMAIL_LOGO_V2_WHITE_URL || "https://ytlg8jezeqmgptjq.public.blob.vercel-storage.com/email/tim-logo-nom-blanc-360.png";

// Société (surchargable par variables d'env).
const COMPANY_NAME = "Tim Management";
export const COMPANY_ADDRESS = process.env.COMPANY_ADDRESS || "44 quai Jayr, 69009 Lyon";

// Réseaux sociaux (liens réels TIM ; surchargables par variables d'env).
const SOCIAL: Array<{ label: string; glyph: string; url: string }> = [
  {
    label: "Facebook",
    glyph: "f",
    url:
      process.env.SOCIAL_FACEBOOK ||
      "https://www.facebook.com/people/Tim-Management/100089093203235/",
  },
  {
    label: "LinkedIn",
    glyph: "in",
    url: process.env.SOCIAL_LINKEDIN || "https://www.linkedin.com/company/76087369/",
  },
  {
    label: "Instagram",
    glyph: "ig",
    url: process.env.SOCIAL_INSTAGRAM || "https://www.instagram.com/tim.management.co/",
  },
];

/**
 * Neutralise une valeur saisie avant de la poser dans du HTML.
 *
 * Le guillemet compte autant que le chevron : ces gabarits interpolent aussi à
 * l'INTÉRIEUR d'attributs (`title`, `alt`, `href`), et une valeur qui contient
 * un guillemet y ferme l'attribut pour en ouvrir un autre. L'esperluette passe
 * en premier, sinon elle ré-échapperait les entités produites juste après.
 */
export const escape = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function socialRow(): string {
  const items = SOCIAL.map(
    (s) =>
      `<a href="${s.url}" title="${s.label}" style="display:inline-block;width:38px;height:38px;line-height:38px;text-align:center;background:${NAVY};border-radius:9px;color:#ffffff;font-family:${FONT};font-weight:800;font-size:15px;text-decoration:none;margin:0 5px;">${s.glyph}</a>`,
  ).join("");
  return `<tr><td align="center" style="padding:22px 28px;background:#ffffff;">${items}</td></tr>`;
}

/**
 * Le titre de la charte V2 : un point final rouge (« étincelle »). Pas de point
 * après un titre qui finit déjà par « ? », « ! », « : », « … » ou un symbole
 * (« ✓ ») ; un point déjà présent est simplement coloré.
 */
export function v2Title(html: string): string {
  const t = html.trimEnd();
  // Seulement après un mot (lettre, chiffre, guillemet, parenthèse) : ni après « ? ! : … », ni après un symbole ou un emoji.
  if (!/[\p{L}\p{N}»")\.]$/u.test(t)) return t;
  const body = t.endsWith(".") ? t.slice(0, -1) : t;
  return `${body}<span style="color:${V2.etincelle};">.</span>`;
}

/**
 * Enveloppe commune des messages CLIENTS (charte V2, 16/12/2026) : le logo sur
 * fond brume, une carte blanche bordée de nuit avec son ombre décalée, le titre
 * à point rouge, le corps, l'encadré « Besoin d'aide ? » en cobalt pâle, puis
 * le pied nuit (logo blanc, réseaux, société, adresse). Le contenu est celui
 * d'avant : seul l'habillage change.
 */
export function shell(opts: {
  heading: string;
  preheader?: string;
  bodyHtml: string;
  /** Visuel du message (annonce d'un développement) : en tête de carte, arrondi. */
  heroImageUrl?: string;
  recipientEmail?: string;
}): string {
  const { heading, preheader = "", bodyHtml, heroImageUrl, recipientEmail } = opts;
  const F = V2.font;
  const hero = heroImageUrl
    ? `<tr><td style="padding:24px 32px 0;"><img src="${escape(heroImageUrl)}" alt="" width="534" style="display:block;width:100%;max-width:534px;height:auto;border:0;border-radius:12px;"></td></tr>`
    : "";
  const social = SOCIAL.map((s) => `<a href="${s.url}" style="color:#ffffff;text-decoration:underline;">${s.label}</a>`).join("&nbsp;&nbsp;&middot;&nbsp;&nbsp;");
  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
${FONTS_LINK}
<style>
  a { color:${V2.cobaltFonce}; }
  @media (max-width:620px) { .v2-marge { padding-left:20px !important; padding-right:20px !important; } .v2-titre { font-size:26px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:${V2.brume};">
<span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;mso-hide:all;">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${V2.brume};">
  <tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">

      <!-- Logo, sur le fond brume -->
      <tr><td class="v2-marge" style="padding:0 32px 20px;">
        <img src="${LOGO_V2_URL}" alt="Tim Management" width="168" style="display:block;width:168px;height:auto;border:0;">
      </td></tr>

      <!-- Carte : bordure nuit, ombre décalée (ignorée par Outlook : la bordure suffit) -->
      <tr><td style="background:#ffffff;border:1.5px solid ${V2.nuit};border-radius:20px;box-shadow:8px 8px 0 ${V2.ombre};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${hero}
          <tr><td class="v2-marge" style="padding:32px 32px 4px;font-family:${F};">
            <h1 class="v2-titre" style="margin:0 0 20px;font-family:${F};font-size:30px;line-height:1.15;font-weight:700;letter-spacing:-0.02em;color:${V2.nuit};">${v2Title(heading)}</h1>
            ${bodyHtml}
          </td></tr>

          <!-- Besoin d'aide ? -->
          <tr><td class="v2-marge" style="padding:12px 32px 32px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${V2.cobaltPale};border-radius:20px;">
              <tr><td style="padding:20px 24px;font-family:${F};">
                <p style="margin:0 0 6px;font-family:${F};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${V2.encreCobalt};">Besoin d'aide ?</p>
                <p style="margin:0;font-family:${F};font-size:15px;line-height:1.55;color:${V2.nuit};">Notre équipe support est disponible si vous avez la moindre question${
                  REPLY_ENABLED
                    ? " — vous pouvez <strong>répondre directement à cet e-mail</strong>"
                    : ` via le <a href="${SITE_URL}/contact" style="color:${V2.cobaltFonce};font-weight:600;text-decoration:underline;">centre d'aide</a>`
                }.</p>
              </td></tr>
            </table>
          </td></tr>
        </table>
      </td></tr>

      <!-- Pied : fond nuit, logo blanc -->
      <tr><td style="padding-top:24px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${V2.nuit};border-radius:20px;">
          <tr><td class="v2-marge" style="padding:28px 32px;font-family:${F};">
            <img src="${LOGO_V2_WHITE_URL}" alt="Tim Management" width="132" style="display:block;width:132px;height:auto;border:0;margin:0 0 16px;">
            <p style="margin:0 0 14px;font-family:${F};font-size:15px;line-height:1.5;color:#ffffff;">Cordialement,<br><strong>Votre équipe ${COMPANY_NAME}</strong></p>
            <p style="margin:0 0 14px;font-family:${F};font-size:13px;line-height:1.5;">${social}</p>
            <p style="margin:0;font-family:${F};font-size:12px;line-height:1.6;color:${V2.lueur};">${COMPANY_NAME} · ${COMPANY_ADDRESS}${
              recipientEmail
                ? `<br>Cet e-mail a été envoyé à ${escape(recipientEmail)} · <a href="${SITE_URL}/contact" style="color:#ffffff;text-decoration:underline;">centre d'aide</a>`
                : ""
            }</p>
          </td></tr>
        </table>
      </td></tr>

    </table>
  </td></tr>
</table>
</body></html>`;
}

/**
 * Enveloppe des messages MARKETING — les séquences de relance.
 *
 * Même charte que `shell()` (encadré d'aide, réseaux, pied marine) mais sans
 * le bandeau logo : le hero ouvre directement le message. Autre rythme aussi :
 * un hero qui annonce le sujet, des bandes d'images, un seul bouton d'action,
 * et surtout un lien de DÉSINSCRIPTION.
 *
 * Gabarit séparé plutôt qu'option de `shell()` : les e-mails de service ne
 * doivent jamais hériter par accident d'un lien de désinscription — un client
 * qui se désinscrirait depuis un accusé de réception cesserait de recevoir ce
 * qu'il a lui-même demandé.
 */
export function marketingShell(opts: {
  /** Titre du hero, en gros et en gras. */
  heading: string;
  preheader?: string;
  bodyHtml: string;
  /** Image du hero, à droite du titre. Le hero tient sans elle. */
  heroImageUrl?: string;
  recipientEmail?: string;
  /** Obligatoire : un message commercial sans sortie est une plainte en attente. */
  unsubscribeUrl: string;
}): string {
  const { bodyHtml, heroImageUrl, recipientEmail, unsubscribeUrl } = opts;
  /**
   * Titre et pré-en-tête viennent de la BASE : ils sont saisis en back-office.
   * Pas une faille — personne d'hostile n'écrit là — mais une esperluette dans
   * « Heures & absences » suffit à produire du HTML invalide, et un guillemet
   * dans un attribut casse la mise en page chez la moitié des messageries.
   */
  const heading = escape(opts.heading);
  const preheader = escape(opts.preheader ?? "");
  const F = V2.font;
  const title = `<h1 class="v2-titre" style="margin:0;font-family:${F};font-size:30px;line-height:1.12;font-weight:700;letter-spacing:-0.02em;color:${V2.nuit};">${v2Title(heading)}</h1>`;
  // Charte V2 (16/12/2026) : le hero est un panneau cobalt pâle dans la carte, l'image à droite arrondie à 12 px.
  const hero = heroImageUrl
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${V2.cobaltPale};border-radius:20px;"><tr>
         <td width="46%" style="padding:28px 8px 28px 26px;vertical-align:middle;">${title}</td>
         <td width="54%" style="padding:14px 14px 14px 6px;vertical-align:middle;">
           <img src="${escape(heroImageUrl)}" alt="" width="290" style="display:block;width:100%;max-width:290px;border:0;border-radius:12px;">
         </td>
       </tr></table>`
    : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${V2.cobaltPale};border-radius:20px;"><tr><td style="padding:30px 26px;">${title}</td></tr></table>`;
  const social = SOCIAL.map((s) => `<a href="${s.url}" style="color:#ffffff;text-decoration:underline;">${s.label}</a>`).join("&nbsp;&nbsp;&middot;&nbsp;&nbsp;");

  const cardHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="padding:20px 20px 0;">${hero}</td></tr>
          <tr><td class="v2-marge" style="padding:28px 32px 8px;font-family:${F};">${bodyHtml}</td></tr>
          <tr><td class="v2-marge" style="padding:8px 32px 32px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${V2.brume};border:1px solid ${V2.filet};border-radius:20px;">
              <tr><td style="padding:20px 24px;font-family:${F};">
                <p style="margin:0 0 6px;font-family:${F};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${V2.ardoise};">Besoin d'aide ?</p>
                <p style="margin:0;font-family:${F};font-size:15px;line-height:1.55;color:${V2.nuit};">Notre équipe est disponible si vous avez la moindre question : <a href="mailto:support@tim-management.co" style="color:${V2.cobaltFonce};font-weight:600;text-decoration:underline;">support@tim-management.co</a> · <strong>09 72 12 59 03</strong></p>
              </td></tr>
            </table>
          </td></tr>
        </table>`;
  return marketingFrame({ preheader, cardHtml, recipientEmail, unsubscribeUrl, social });
}

/**
 * Le cadre des e-mails marketing (charte V2) : logo, carte blanche à ombre
 * décalée, pied nuit. Partagé par `marketingShell` et `sceneShell` : seul le
 * contenu de la carte change. `preheader` est déjà échappé.
 */
function marketingFrame(o: { preheader: string; cardHtml: string; recipientEmail?: string; unsubscribeUrl: string; social: string }): string {
  const { preheader, cardHtml, recipientEmail, unsubscribeUrl, social } = o;
  const F = V2.font;
  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
${FONTS_LINK}
<style>
  a { color:${V2.cobaltFonce}; }
  @media (max-width:620px) { .v2-marge { padding-left:20px !important; padding-right:20px !important; } .v2-titre { font-size:26px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:${V2.brume};">
<span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;mso-hide:all;">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${V2.brume};">
  <tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">

      <tr><td class="v2-marge" style="padding:0 32px 20px;">
        <img src="${LOGO_V2_URL}" alt="Tim Management" width="168" style="display:block;width:168px;height:auto;border:0;">
      </td></tr>

      <tr><td style="background:#ffffff;border:1.5px solid ${V2.nuit};border-radius:20px;box-shadow:8px 8px 0 ${V2.ombre};">
        ${cardHtml}
      </td></tr>

      <tr><td style="padding-top:24px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${V2.nuit};border-radius:20px;">
          <tr><td class="v2-marge" style="padding:28px 32px;font-family:${F};">
            <img src="${LOGO_V2_WHITE_URL}" alt="Tim Management" width="132" style="display:block;width:132px;height:auto;border:0;margin:0 0 16px;">
            <p style="margin:0 0 14px;font-family:${F};font-size:15px;line-height:1.5;color:#ffffff;">Cordialement,<br><strong>Votre équipe ${COMPANY_NAME}</strong></p>
            <p style="margin:0 0 14px;font-family:${F};font-size:13px;line-height:1.5;">${social}</p>
            <p style="margin:0;font-family:${F};font-size:12px;line-height:1.6;color:${V2.lueur};">${COMPANY_NAME} · ${COMPANY_ADDRESS}${recipientEmail ? `<br>Cet e-mail a été envoyé à ${escape(recipientEmail)}` : ""}<br><a href="${unsubscribeUrl}" style="color:#ffffff;text-decoration:underline;font-weight:700;">Se désabonner</a></p>
          </td></tr>
        </table>
      </td></tr>

    </table>
  </td></tr>
</table>
</body></html>`;
}

/**
 * Enveloppe du style « Scène » (16/12/2026) : le même cadre que les e-mails
 * marketing, mais la carte est entièrement dessinée par la scène du thème
 * (sequence-scenes.ts). `cardHtml` est du HTML déjà sûr.
 */
export function sceneShell(opts: { preheader?: string; cardHtml: string; recipientEmail?: string; unsubscribeUrl: string }): string {
  const social = SOCIAL.map((s) => `<a href="${s.url}" style="color:#ffffff;text-decoration:underline;">${s.label}</a>`).join("&nbsp;&nbsp;&middot;&nbsp;&nbsp;");
  return marketingFrame({ preheader: escape(opts.preheader ?? ""), cardHtml: opts.cardHtml, recipientEmail: opts.recipientEmail, unsubscribeUrl: opts.unsubscribeUrl, social });
}

/**
 * Enveloppe SOBRE — un message qui doit ressembler à un e-mail écrit à la main.
 *
 * Ni logo, ni bandeau, ni bouton, ni pied de page. C'est le point, et pas une
 * économie de moyens : une relance qui demande « votre projet est-il toujours
 * d'actualité ? » perd tout son sens dans un habillage de campagne — et un
 * encart « Ne plus recevoir ces messages » sous la signature dit au lecteur
 * qu'il est sur une liste, pas dans une conversation.
 *
 * ⚠️ La désinscription n'a pas disparu pour autant. Elle passe par les en-têtes
 * `List-Unsubscribe` (posés à l'envoi par `sequence-send`), que Gmail, Outlook
 * et Apple Mail affichent EUX-MÊMES en haut du message. Le moyen de s'opposer
 * reste donc offert à chaque envoi, en un clic, sans rien peser dans le texte.
 * Et une réponse suffit : elle arrête la séquence.
 *
 * La signature est fournie DÉJÀ RENDUE : elle est fabriquée par
 * `modules/partner/lib/signature`, à partir de la fiche du partenaire. Il n'y en
 * a qu'une dans le logiciel, et elle est la même partout.
 */
export function plainShell(opts: {
  preheader?: string;
  bodyHtml: string;
  /** Formule de politesse, avant la signature. */
  closing?: string;
  /** Signature déjà rendue (voir renderSignature). Vide = pas de bloc. */
  signatureHtml?: string;
}): string {
  const { bodyHtml, closing, signatureHtml } = opts;
  const preheader = escape(opts.preheader ?? "");
  const font = V2.font;

  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
${FONTS_LINK}
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;mso-hide:all;">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;">
  <tr><td style="padding:26px 22px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;">
      <tr><td style="font-family:${font};font-size:15px;line-height:1.7;color:${V2.nuit};">
        ${bodyHtml}
        ${closing ? `<p style="margin:26px 0 20px;font-family:${font};font-size:15px;line-height:1.7;color:${V2.nuit};">${escape(closing)}</p>` : ""}
        ${signatureHtml ?? ""}
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

export function paragraph(text: string): string {
  return `<p style="margin:0 0 16px;font-family:${V2.font};font-size:16px;line-height:1.6;color:${V2.nuit};">${text}</p>`;
}

/** Encadré mettant en valeur un numéro de suivi (V2 : brume, filet, rayon 20 ; la valeur en nuit, elle ne se clique pas). */
export function refBox(label: string, value: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 20px;">
    <tr><td style="padding:16px 22px;background:${V2.brume};border:1px solid ${V2.filet};border-radius:20px;">
      <span style="font-family:${V2.font};font-size:12px;font-weight:700;color:${V2.ardoise};text-transform:uppercase;letter-spacing:.08em;">${label}</span><br>
      <span style="font-family:${V2.font};font-size:26px;font-weight:700;letter-spacing:-0.01em;color:${V2.nuit};">${value}</span>
    </td></tr></table>`;
}

// ─── Charte ÉQUIPE : partenaires et TIM ──────────────────────────────────────

export type TeamAudience = "partenaire" | "tim";

/**
 * Couleur du destinataire — les MÊMES que dans le back-office (pastilles
 * d'acteur : partenaire en bleu, TIM en violet). Ce qu'on lit dans l'e-mail
 * ressemble à ce qu'on retrouve dans l'écran qu'il ouvre.
 */
const TEAM_ACCENT: Record<TeamAudience, string> = { partenaire: V2.cobalt, tim: "#6b46c1" };
const TEAM_CHIP: Record<TeamAudience, string> = { partenaire: "Espace partenaire", tim: "Équipe TIM" };
const TEAM_OUTER = V2.brume; // fond général (charte V2)
const TEAM_SOFT = V2.brume; // fonds d'encadrés et de pied

/** Bouton d'action de la charte équipe : cobalt, la couleur de ce qui se clique (charte V2). */
export const teamButton = (label: string, url: string): string =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px;"><tr><td bgcolor="${V2.cobalt}" style="border-radius:12px;">
     <a href="${url}" style="display:inline-block;padding:14px 22px;background:${V2.cobalt};border-radius:12px;color:#ffffff;font-family:${V2.font};font-size:15px;font-weight:600;text-decoration:none;">${escape(label)} →</a>
   </td></tr></table>`;

/**
 * Fiche de faits : libellé à gauche, valeur à droite, une ligne par fait.
 * Libellés et valeurs sont ÉCHAPPÉS ici — les appelants passent du texte brut.
 */
export const teamRows = (rows: Array<[string, string]>): string =>
  rows.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:14px 0 6px;border-top:1px solid ${V2.filet};">${rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:8px 14px 8px 0;border-bottom:1px solid ${V2.filet};font-family:${V2.font};font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:${V2.ardoise};white-space:nowrap;vertical-align:top;">${escape(k)}</td><td style="padding:8px 0;border-bottom:1px solid ${V2.filet};font-family:${V2.font};font-size:14px;line-height:1.45;font-weight:600;color:${V2.nuit};">${escape(v)}</td></tr>`,
        )
        .join("")}</table>`
    : "";

/** Encadré de consigne ou de contexte, liseré de la couleur du destinataire. Texte brut, échappé ici. */
export const teamNote = (text: string, audience: TeamAudience = "tim"): string =>
  `<div style="margin:16px 0;padding:12px 16px;background:${V2.cobaltPale};border-left:3px solid ${TEAM_ACCENT[audience]};border-radius:0 12px 12px 0;font-family:${V2.font};font-size:14px;line-height:1.55;color:${V2.nuit};white-space:pre-wrap;">${escape(text)}</div>`;

/** Titre de section, en capitales discrètes. Texte brut, échappé ici. */
export const teamSection = (title: string, audience: TeamAudience = "tim"): string =>
  `<p style="margin:22px 0 6px;font-family:${V2.font};font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${TEAM_ACCENT[audience]};">${escape(title)}</p>`;

/** Paragraphe courant de la charte équipe. HTML déjà sûr. */
export const teamParagraph = (html: string): string =>
  `<p style="margin:0 0 12px;font-family:${V2.font};font-size:15px;line-height:1.6;color:${V2.nuit};">${html}</p>`;

/**
 * Enveloppe de la charte ÉQUIPE.
 *
 * Ce qui la distingue de `shell()`, volontairement :
 *  - une barre NUIT avec un mot-symbole en texte (pas le logo image : un
 *    message de travail doit se lire images bloquées, et ne pas ressembler à
 *    une campagne) — charte V2 depuis le 16/12/2026 ;
 *  - une PASTILLE qui dit à qui l'on parle — « Espace partenaire » en bleu,
 *    « Équipe TIM » en violet — et un liseré de la même couleur ;
 *  - un surtitre, un titre, des faits, un bouton cobalt ; ni réseaux sociaux,
 *    ni encadré d'aide, ni pied corporate.
 *
 * `heading`, `kicker` et `preheader` sont échappés ici ; `bodyHtml` est du HTML
 * déjà sûr (composé avec teamRows / teamNote / teamParagraph, qui échappent).
 */
export function teamShell(opts: {
  audience: TeamAudience;
  heading: string;
  /** Surtitre, au-dessus du titre : « Phase de test », « Rappels », « Support ». */
  kicker?: string;
  preheader?: string;
  bodyHtml: string;
  cta?: { label: string; url: string };
  /** Liens secondaires, sous le bouton. */
  links?: Array<{ label: string; url: string }>;
  recipientEmail?: string;
}): string {
  const { audience, bodyHtml, cta, links = [], recipientEmail } = opts;
  const accent = TEAM_ACCENT[audience];
  const heading = v2Title(escape(opts.heading));
  const kicker = opts.kicker ? escape(opts.kicker) : null;
  const preheader = escape(opts.preheader ?? "");

  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
${FONTS_LINK}
</head>
<body style="margin:0;padding:0;background:${TEAM_OUTER};">
<span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;mso-hide:all;">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${TEAM_OUTER};">
  <tr><td align="center" style="padding:24px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1.5px solid ${V2.nuit};border-radius:20px;overflow:hidden;box-shadow:8px 8px 0 ${V2.ombre};">

      <!-- Barre marine : mot-symbole + pastille du destinataire -->
      <tr><td bgcolor="${V2.nuit}" style="padding:16px 24px;background:${V2.nuit};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td style="font-family:${V2.font};font-size:18px;font-weight:700;letter-spacing:.02em;color:#ffffff;">TIM<span style="color:${V2.etincelle};">.</span> <span style="font-weight:500;color:${V2.lueur};">· Support</span></td>
          <td align="right"><span style="display:inline-block;padding:5px 10px;background:${accent};border-radius:8px;font-family:${V2.font};font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#ffffff;">${TEAM_CHIP[audience]}</span></td>
        </tr></table>
      </td></tr>
      <tr><td style="height:4px;background:${accent};font-size:0;line-height:0;">&nbsp;</td></tr>

      <!-- Corps -->
      <tr><td style="padding:28px 28px 26px;">
        ${kicker ? `<p style="margin:0 0 8px;font-family:${V2.font};font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${accent};">${kicker}</p>` : ""}
        <h1 style="margin:0 0 16px;font-family:${V2.font};font-size:24px;line-height:1.25;font-weight:700;color:${V2.nuit};">${heading}</h1>
        ${bodyHtml}
        ${cta ? teamButton(cta.label, cta.url) : ""}
        ${
          links.length
            ? `<p style="margin:14px 0 0;font-family:${V2.font};font-size:13px;color:${V2.ardoise};">${links
                .map((l) => `<a href="${l.url}" style="color:${V2.cobalt};text-decoration:underline;">${escape(l.label)}</a>`)
                .join(" · ")}</p>`
            : ""
        }
      </td></tr>

      <!-- Pied : discret, sans réseaux ni adresse -->
      <tr><td style="padding:16px 28px;background:${TEAM_SOFT};border-top:1px solid ${V2.filet};">
        <p style="margin:0;font-family:${V2.font};font-size:12px;line-height:1.5;color:${V2.ardoise};">${
          audience === "tim"
            ? `Notification interne · ${COMPANY_NAME}.`
            : `L'équipe support ${COMPANY_NAME} — vous pouvez répondre à ce message.`
        } <a href="${adminUrl("")}" style="color:${V2.cobalt};text-decoration:underline;">Ouvrir le back-office</a>${
          recipientEmail ? `<br>Envoyé à ${escape(recipientEmail)}` : ""
        }</p>
      </td></tr>

    </table>
  </td></tr>
</table>
</body></html>`;
}

/**
 * Alerte INTERNE (ou action attendue d'un partenaire) : des faits, un message,
 * un lien. Raccourci de `teamShell` — TOUT LE TEXTE REÇU EST ÉCHAPPÉ, les
 * appelants passent des valeurs BRUTES.
 *
 * L'échappement vivait auparavant chez chaque appelant : deux d'entre eux
 * l'avaient, quatre l'avaient oublié, et il n'existait aucun endroit d'où le
 * constater. Or ces messages affichent exactement ce qu'un partenaire a saisi —
 * raison sociale, adresse de facturation, liste de contrôle. « Dupont & Fils »
 * suffisait à produire un HTML invalide dans le message même qui sert à trancher
 * un Go/No-Go.
 *
 * Les URL ne sont pas échappées : elles ne viennent jamais d'une saisie, elles
 * sont fabriquées par `adminUrl` à partir d'identifiants.
 */
export function internalNotice(args: {
  heading: string;
  /** Surtitre : de quel chantier vient l'alerte (« Phase de test », « Support »…). */
  kicker?: string;
  /** Défaut : TIM. `partenaire` quand l'action attendue est la sienne. */
  audience?: TeamAudience;
  /** Libellé et valeur, en TEXTE BRUT — l'échappement se fait ici. */
  rows: Array<[string, string]>;
  message?: string;
  cta: { label: string; url: string };
  /** Liens secondaires en pied (fiche client, fiche partenaire…). */
  links?: Array<{ label: string; url: string }>;
}): string {
  const audience = args.audience ?? "tim";
  return teamShell({
    audience,
    heading: args.heading,
    kicker: args.kicker,
    bodyHtml: teamRows(args.rows) + (args.message ? teamNote(args.message, audience) : ""),
    cta: args.cta,
    links: args.links,
  });
}
