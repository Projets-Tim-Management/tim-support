import { SITE_URL, escape, paragraph, shell, V2 } from "@/core/lib/email-template";

// Charte V2 (16/12/2026) : les couleurs des messages clients.
const BORDER = V2.filet;
const FONT = V2.font;
const INK = V2.nuit;
const MUTED = V2.ardoise;

/**
 * « C'est disponible » — l'e-mail au client qui avait demandé un développement.
 *
 * Il part depuis la fenêtre « Prévenir les demandeurs » de la fiche du
 * développement (voir admin/AnnounceField), quand on le passe dans un statut
 * qui porte ce rôle — un message PAR destinataire, jamais de copie, avec
 * l'intitulé que l'équipe a relu dans la fenêtre.
 *
 * Charte CLIENT (`shell`) : le destinataire est un prospect ou un client, pas
 * l'équipe. Une seule demande dans le message — organiser une démo ou un
 * échange — dite à la première personne du pluriel : c'est TIM qui écrit, le
 * partenaire n'est pas nommé (demandé le 11/09/2026). La réponse, elle, lui
 * arrive (Reply-To posé à l'envoi).
 *
 * Les textes et l'image se reprennent en back-office (Développements → Paramètres →
 * Modèles d'e-mail → « C'est disponible », global `dev-announce-email`). Un
 * champ vide = le texte d'origine ci-dessous : vider un champ ramène
 * l'original, et rien ne change tant que personne n'écrit.
 *
 * Pur : la fabrication se teste sans base ni envoi.
 */

export type BuiltEmail = { subject: string; text: string; html: string };

/** Les textes modifiables. Variables : {{titre}} ; **gras** pour mettre en avant. */
export type AnnounceTexts = {
  subject?: string | null;
  heading?: string | null;
  preheader?: string | null;
  intro?: string | null;
  featureLead?: string | null;
  proposalWithBooking?: string | null;
  proposalWithoutBooking?: string | null;
  ctaLabel?: string | null;
  signoff?: string | null;
};

export const ANNOUNCE_VARIABLES = [{ key: "titre", label: "Titre du développement" }];

/** Le texte d'origine — affiché comme valeur par défaut dans le back-office. */
export const DEFAULT_ANNOUNCE_TEXTS: Required<{ [K in keyof AnnounceTexts]: string }> = {
  subject: "Bonne nouvelle : « {{titre}} » est prête !",
  heading: "Bonne nouvelle !",
  preheader: "« {{titre}} » est prête — on vous la montre ?",
  intro:
    "Vous souhaitiez la fonctionnalité **« {{titre}} »** : bonne nouvelle, **elle est prête !** Notre équipe technique l'a réalisée et elle est disponible dès aujourd'hui dans TIM Management.",
  featureLead: "Le détail est sur notre site support :",
  proposalWithBooking:
    "Pour la découvrir, on vous propose une démonstration de 20 minutes ou un simple échange téléphonique, quand ça vous arrange : réservez un créneau ci-dessous, ou répondez à cet e-mail.",
  proposalWithoutBooking:
    "Pour la découvrir, on vous propose une démonstration de 20 minutes ou un simple échange téléphonique, quand ça vous arrange : répondez simplement à cet e-mail.",
  ctaLabel: "Réserver une démo",
  signoff: "À très vite,\nL'équipe TIM Management",
};


export type AnnounceFeature = {
  slug: string;
  title?: string | null;
  shortDescription?: string | null;
  /** « Web », « Mobile » : les étiquettes de la carte. */
  platforms?: string[] | null;
  /** Les titres des parties de la fiche, dans l'ordre : l'encart « pas à pas ». */
  steps?: string[] | null;
  /** Des parties illustrées en vidéo (les messageries ne lisent pas la vidéo : on le dit). */
  hasVideo?: boolean | null;
  /** Une image affichable dans un e-mail (image à la une, ou GIF / image d'une partie), absolue. */
  imageUrl?: string | null;
};

export type AnnounceContext = {
  /** Titre du développement, tel que saisi — c'est ce que le client reconnaîtra. */
  title: string;
  /** Prénom du référent (compte espace client), s'il est connu. */
  contactFirstName?: string | null;
  /** Lien de réservation du partenaire (réglage « lien externe »), s'il en a un. */
  bookingUrl?: string | null;
  /**
   * Les fiches du site support à joindre, dans l'ordre choisi dans la fenêtre
   * d'envoi (par défaut la « Fiche de documentation » du développement).
   * Chacune devient une carte cliquable : titre, courte description, lien.
   */
  features?: AnnounceFeature[] | null;
  recipientEmail?: string;
  /** Textes repris en back-office ; vides ou absents = texte d'origine. */
  texts?: AnnounceTexts | null;
  /** Image du bandeau choisie en back-office (URL absolue) ; absente = le titre seul. */
  heroImageUrl?: string | null;
};

/** Combien d'étapes on montre dans la carte ; le reste se résume en « et N autres ». */
const STEPS_SHOWN = 3;

/**
 * Une fiche de la doc en carte (03/12/2026, refaite : « le visuel ne me plaît
 * pas ») : l'image s'il y en a une, les plateformes, le titre et la description,
 * puis « Dans la fiche, pas à pas » — les premières étapes numérotées — et un vrai
 * bouton. Le client voit ce qu'il va apprendre avant d'ouvrir. Tableaux et styles
 * en ligne : c'est ce que les messageries (Outlook compris) savent afficher.
 */
const featureCard = (f: AnnounceFeature, url: string, fallbackTitle: string) => {
  const title = escape(f.title?.trim() || fallbackTitle);
  const desc = f.shortDescription?.trim();
  const steps = (f.steps ?? []).map((x) => x.trim()).filter(Boolean);
  const more = steps.length - STEPS_SHOWN;
  const badges = (f.platforms ?? [])
    .filter(Boolean)
    .map(
      (p) =>
        `<span style="display:inline-block;margin:0 6px 8px 0;padding:4px 10px;border-radius:8px;background:${V2.cobaltPale};font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:0.03em;color:${V2.encreCobalt};text-transform:uppercase;">${escape(p)}</span>`,
    )
    .join("");
  const image = f.imageUrl
    ? `<tr><td style="padding:0;font-size:0;line-height:0;border-bottom:1px solid ${BORDER};">
         <a href="${url}"><img src="${escape(f.imageUrl)}" alt="${title}" width="538" style="display:block;width:100%;max-width:538px;height:auto;border:0;"></a>
       </td></tr>`
    : "";
  const stepRows = steps
    .slice(0, STEPS_SHOWN)
    .map(
      (label, i) => `<tr>
         <td width="30" style="padding:5px 0;vertical-align:top;">
           <span style="display:inline-block;width:22px;height:22px;border-radius:8px;background:${V2.nuit};font-family:${FONT};font-size:12px;font-weight:700;line-height:22px;text-align:center;color:#ffffff;">${i + 1}</span>
         </td>
         <td style="padding:6px 0 5px;font-family:${FONT};font-size:14px;line-height:1.45;color:${INK};">${escape(label)}</td>
       </tr>`,
    )
    .join("");
  const stepsNote = [more > 0 ? `et ${more} autre${more > 1 ? "s" : ""} étape${more > 1 ? "s" : ""}` : "", f.hasVideo ? "illustrées en vidéo dans la fiche" : ""].filter(Boolean).join(", ");
  const stepsBox = steps.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0 0;border-collapse:separate;"><tr>
         <td style="padding:14px 16px 12px;background:${V2.brume};border-radius:12px;">
           <div style="margin:0 0 4px;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${V2.ardoise};">Dans la fiche, pas à pas</div>
           <table role="presentation" cellpadding="0" cellspacing="0">${stepRows}</table>
           ${stepsNote ? `<div style="margin:4px 0 2px;font-family:${FONT};font-size:13px;color:${MUTED};">${escape(stepsNote.charAt(0).toUpperCase() + stepsNote.slice(1))}.</div>` : ""}
         </td>
       </tr></table>`
    : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:separate;border:1.5px solid ${V2.nuit};border-radius:20px;background:#ffffff;overflow:hidden;">
     ${image}
     <tr><td style="padding:20px 22px 22px;">
       <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
         <td width="46" style="vertical-align:top;padding-top:2px;">
           <div style="width:40px;height:40px;border-radius:12px;background:${V2.cobaltPale};font-size:20px;line-height:40px;text-align:center;">📘</div>
         </td>
         <td style="vertical-align:top;padding-left:12px;">
           ${badges ? `<div>${badges}</div>` : ""}
           <a href="${url}" style="font-family:${FONT};font-size:18px;font-weight:800;line-height:1.3;color:${INK};text-decoration:none;">${title}</a>
           ${desc ? `<div style="margin-top:6px;font-family:${FONT};font-size:14px;line-height:1.55;color:#0a1230;">${escape(desc)}</div>` : ""}
         </td>
       </tr></table>
       ${stepsBox}
       <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0 0;"><tr>
         <td style="border:1px solid ${V2.filet};border-radius:12px;background:#ffffff;">
           <a href="${url}" style="display:inline-block;padding:10px 18px;font-family:${FONT};font-size:14px;font-weight:700;color:${V2.nuit};text-decoration:none;">Voir la fiche pas à pas &rarr;</a>
         </td>
       </tr></table>
     </td></tr>
   </table>`;
};

/** L'en-tête de la partie documentation : une étiquette, puis la phrase d'amorce. */
const docHeader = (lead: string) =>
  `<div style="margin:26px 0 12px;">
     <div style="margin:0 0 6px;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${V2.ardoise};">La documentation</div>
     <div style="font-family:${FONT};font-size:15px;line-height:1.6;color:#0a1230;">${lead}</div>
   </div>`;

const button = (label: string, url: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 8px;"><tr><td>
     <a href="${url}" style="display:inline-block;padding:15px 22px;background:${V2.cobalt};border-radius:12px;color:#ffffff;font-family:${FONT};font-size:16px;font-weight:600;text-decoration:none;">${escape(label)} &rarr;</a>
   </td></tr></table>`;

/** Échappe PUIS met en gras : le texte saisi ne porte jamais de HTML. */
const richHtml = (s: string) => escape(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
const plain = (s: string) => s.replace(/\*\*([^*]+)\*\*/g, "$1");

export function buildAnnounceEmail(ctx: AnnounceContext): BuiltEmail {
  const fill = (s: string) => s.replace(/\{\{\s*titre\s*\}\}/g, ctx.title);
  const t = (key: keyof AnnounceTexts) => fill(ctx.texts?.[key]?.trim() || DEFAULT_ANNOUNCE_TEXTS[key]);
  const oneLine = (s: string) => plain(s).replace(/\s*\n\s*/g, " ").trim();

  const hello = ctx.contactFirstName?.trim() ? `Bonjour ${ctx.contactFirstName.trim()},` : "Bonjour,";
  const docs = (ctx.features ?? []).filter((f) => f.slug?.trim()).map((f) => ({ f, url: `${SITE_URL}/features/${encodeURIComponent(f.slug.trim())}` }));

  // Le corps, en deux temps : la bonne nouvelle, puis la proposition — avec
  // un bouton de réservation si le partenaire en a un, sinon la réponse.
  const intro = t("intro");
  const proposition = t(ctx.bookingUrl ? "proposalWithBooking" : "proposalWithoutBooking");
  const featureLead = t("featureLead");
  const ctaLabel = oneLine(t("ctaLabel"));
  const signoff = t("signoff");

  const subject = oneLine(t("subject"));

  const text = [
    hello,
    "",
    plain(intro),
    ...(docs.length
      ? [
          "",
          plain(featureLead),
          ...docs.flatMap(({ f, url }) => [
            "",
            `${f.title?.trim() || ctx.title} : ${url}`,
            ...(f.steps ?? []).filter((x) => x.trim()).slice(0, STEPS_SHOWN).map((x, i) => `  ${i + 1}. ${x.trim()}`),
          ]),
        ]
      : []),
    "",
    plain(proposition),
    ...(ctx.bookingUrl ? ["", `${ctaLabel} : ${ctx.bookingUrl}`] : []),
    "",
    plain(signoff),
  ].join("\n");

  const html = shell({
    // `shell` insère titre et pré-en-tête tels quels : on les échappe ici.
    heading: escape(oneLine(t("heading"))),
    // Pas de visuel par défaut (03/12/2026 : la fusée retirée) : le bandeau porte le titre seul, sauf image choisie en back-office.
    heroImageUrl: ctx.heroImageUrl?.trim() || undefined,
    preheader: escape(oneLine(t("preheader"))),
    recipientEmail: ctx.recipientEmail,
    bodyHtml:
      paragraph(escape(hello)) +
      paragraph(richHtml(intro)) +
      (docs.length ? docHeader(richHtml(featureLead)) + docs.map(({ f, url }) => featureCard(f, url, ctx.title)).join("") + `<div style="height:6px;"></div>` : "") +
      paragraph(richHtml(proposition)) +
      (ctx.bookingUrl ? button(ctaLabel, ctx.bookingUrl) : "") +
      `<p style="margin:18px 0 0;font-family:${FONT};font-size:15px;color:#0a1230;">${richHtml(signoff)}</p>`,
  });

  return { subject, text, html };
}
