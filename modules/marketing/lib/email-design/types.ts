/**
 * Designs d'e-mail sur mesure (03/12/2026) — l'éditeur par blocs de l'e-mail de
 * masse, dans l'esprit de Brevo : on empile des blocs (accroche, titre, texte,
 * image, bouton, tuiles…), on règle textes, alignement et couleurs, et le même
 * moteur (render.ts) dessine le canevas de l'éditeur, l'aperçu et l'e-mail envoyé.
 *
 * Un design est du JSON : il se sauvegarde tel quel (collection `email-designs`)
 * et se relit sans migration quand un bloc gagne un réglage — chaque bloc a ses
 * valeurs par défaut, complétées à la lecture (`normalizeDesign`).
 *
 * Les textes acceptent `**gras**`, `[lien](https://…)`, les retours à la ligne et
 * `{{prenom}}`. Pur : partagé par le navigateur et le serveur.
 */

export type Align = "left" | "center";

/**
 * Les arrondis (03/12/2026) : définis UNE fois dans le style, par type
 * d'élément — pastilles, boutons, tuiles… —, et tout l'e-mail les suit. C'est
 * ce qui garde la cohérence : deux tuiles ne peuvent pas avoir deux arrondis.
 * « Moyen » (« Pilule » pour les pastilles) est le dessin d'origine.
 */
export type RadiusLevel = "none" | "small" | "medium" | "large" | "full";
export type RadiusKey = "card" | "panel" | "button" | "image" | "tile" | "bubble" | "pill";
type Radii = Record<RadiusKey, RadiusLevel>;

export const RADIUS_LABELS: Record<RadiusLevel, string> = { none: "Carré", small: "Léger", medium: "Moyen", large: "Arrondi", full: "Pilule" };

/**
 * Charte V2 (16/12/2026) : « Moyen » donne les rayons de la charte — 20 px pour
 * la carte, les panneaux et les tuiles, 12 px pour les boutons et les images,
 * 8 px pour les étiquettes. Plus de « Pilule » : un design enregistré avec
 * reprend la valeur par défaut. Chaque type d'élément : son nom, ce qu'il
 * couvre, et ses arrondis en pixels par niveau.
 */
export const RADIUS_ELEMENTS: { key: RadiusKey; label: string; hint: string; px: Partial<Record<RadiusLevel, number>> }[] = [
  { key: "card", label: "Carte de l'e-mail", hint: "Le grand cadre blanc", px: { none: 0, small: 12, medium: 20, large: 28 } },
  { key: "panel", label: "Panneaux", hint: "Accroche, bandeau final, en-tête coloré", px: { none: 0, small: 12, medium: 20, large: 28 } },
  { key: "button", label: "Boutons", hint: "Tous les boutons", px: { none: 0, small: 8, medium: 12, large: 16 } },
  { key: "image", label: "Images", hint: "Images, photo rectangulaire", px: { none: 0, small: 8, medium: 12, large: 20 } },
  { key: "tile", label: "Tuiles et cartes", hint: "Tuiles, deux cartes, étapes, cadre de la conversation", px: { none: 0, small: 12, medium: 20, large: 24 } },
  { key: "bubble", label: "Bulles", hint: "Messages de la conversation, pièce jointe", px: { none: 0, small: 8, medium: 12, large: 20 } },
  { key: "pill", label: "Étiquettes", hint: "« ✨ Nouveau », étiquettes des cartes", px: { none: 0, small: 4, medium: 8, large: 12 } },
];

const DEFAULT_RADII: Radii = { card: "medium", panel: "medium", button: "medium", image: "medium", tile: "medium", bubble: "medium", pill: "medium" };

/** L'arrondi d'un type d'élément, en pixels. */
export const radiusPx = (radii: Radii, key: RadiusKey): number => {
  const el = RADIUS_ELEMENTS.find((e) => e.key === key)!;
  return el.px[radii[key]] ?? el.px[DEFAULT_RADII[key]] ?? 0;
};

export type Theme = {
  /** Couleur d'accent : boutons, sur-titres, coches. */
  accent: string;
  /** Couleur sombre : titres, bouton principal, bandeau final. */
  dark: string;
  /** Fond autour de la carte blanche. */
  background: string;
  /** Le logo de marque (onglet Style, médiathèque « E-mail · Style ») : celui des en-têtes « Le mien ». */
  logoUrl: string;
  /** L'arrondi de chaque type d'élément. */
  radii: Radii;
};

export type ListItem = { text: string; url?: string };
export type Tile = { icon: string; title: string; text: string; color: string };
export type Card = { tag: string; color: string; tint: string; items: ListItem[]; linkLabel: string; linkUrl: string };
export type ChatMessage = { who: string; text: string; mine: boolean; file?: string };

/** L'en-tête (enrichi le 03/12/2026) : quel logo, et quoi à droite. */
type HeaderBlock = {
  id: string;
  type: "header";
  logo: "tim" | "custom" | "none";
  logoUrl: string;
  logoSize: "small" | "medium" | "large";
  layout: "split" | "center";
  right: "text" | "photo" | "button" | "none";
  note: string;
  photoUrl: string;
  photoShape: "round" | "rounded";
  photoSize: "small" | "medium" | "large";
  buttonLabel: string;
  buttonUrl: string;
  tint: string;
};

export type Block =
  | HeaderBlock
  | {
      id: string;
      type: "hero";
      tint: string;
      pill: string;
      title: string;
      text: string;
      buttonLabel: string;
      buttonUrl: string;
      imageUrl: string;
      /** L'image : sous le bouton, ou à droite du titre. */
      imagePosition: "below" | "right";
      align: Align;
    }
  | { id: string; type: "heading"; eyebrow: string; title: string; align: Align }
  | { id: string; type: "text"; text: string; align: Align; size: "small" | "normal" | "large" }
  | { id: string; type: "image"; url: string; alt: string; link: string; width: 100 | 75 | 50; align: Align; rounded: boolean }
  | { id: string; type: "button"; label: string; url: string; align: Align; style: "dark" | "accent" | "outline" }
  | { id: string; type: "tiles"; tiles: Tile[] }
  | { id: string; type: "cards"; cards: Card[] }
  | {
      id: string;
      type: "steps";
      steps: string[];
      /** Le numéro : en texte coloré (« 01 »), dans une pastille pleine, ou dans un cercle tracé. */
      numberStyle: "text" | "filled" | "ring";
      numberFormat: "padded" | "plain";
      numberSize: "small" | "medium" | "large";
      /** La couleur des numéros ; vide = la couleur d'accent du style. */
      numberColor: string;
      tint: string;
      dividers: boolean;
    }
  | {
      id: string;
      type: "chat";
      title: string;
      subtitle: string;
      icon: string;
      messages: ChatMessage[];
      /** La pastille d'état à droite de l'en-tête (« ● En ligne ») : vide = masquée. */
      status: string;
      statusColor: string;
      statusTint: string;
      /** Les trois petits points « en train d'écrire », en bas de la conversation, et qui écrit (facultatif). */
      typing: boolean;
      typingWho: string;
    }
  | { id: string; type: "cta"; title: string; text: string; buttonLabel: string; buttonUrl: string }
  | { id: string; type: "divider"; space: "small" | "large"; line: boolean }
  | { id: string; type: "signature"; text: string };

export type BlockType = Block["type"];

export type Design = { theme: Theme; blocks: Block[] };

/** Charte V2 : l'accent est le cobalt (ce qui se clique), le sombre la nuit, le fond la brume. */
export const DEFAULT_THEME: Theme = { accent: "#1f4fe0", dark: "#0a1230", background: "#f5f7ff", logoUrl: "", radii: { ...DEFAULT_RADII } };

/** Les teintes claires de la charte V2 (fonds de panneaux, tuiles, étiquettes). */
export const TINTS: { label: string; value: string }[] = [
  { label: "Cobalt pâle", value: "#e2e9ff" },
  { label: "Brume", value: "#f5f7ff" },
  { label: "Crème", value: "#fff1de" },
  { label: "Vert succès", value: "#e3f4ea" },
  { label: "Rose alerte", value: "#fde7e9" },
  { label: "Blanc", value: "#ffffff" },
];

/** Les couleurs vives de la charte V2 ; une couleur libre reste possible. Le rouge ponctue (coches, numéros), il ne se clique pas. */
export const COLORS: { label: string; value: string }[] = [
  { label: "Cobalt", value: "#1f4fe0" },
  { label: "Encre cobalt", value: "#1838b0" },
  { label: "Nuit", value: "#0a1230" },
  { label: "Étincelle (rouge)", value: "#e0303d" },
  { label: "Vert succès", value: "#17603a" },
  { label: "Ardoise", value: "#555c78" },
];

/** Le catalogue de la palette : l'ordre est celui de l'écran. */
export const BLOCK_CATALOG: { type: BlockType; label: string; icon: string; hint: string }[] = [
  { type: "header", label: "En-tête", icon: "🏷️", hint: "Logo et petite mention" },
  { type: "hero", label: "Accroche", icon: "✨", hint: "Panneau coloré, grand titre, bouton" },
  { type: "heading", label: "Titre", icon: "🔠", hint: "Sur-titre et titre de section" },
  { type: "text", label: "Texte", icon: "📝", hint: "Court ou long, gauche ou centré" },
  { type: "image", label: "Image", icon: "🖼️", hint: "Pleine largeur ou centrée" },
  { type: "button", label: "Bouton", icon: "🔘", hint: "Un lien bien visible" },
  { type: "tiles", label: "Tuiles", icon: "🧩", hint: "Deux ou trois atouts côte à côte" },
  { type: "cards", label: "Deux cartes", icon: "🗂️", hint: "Deux colonnes avec liste" },
  { type: "steps", label: "Étapes", icon: "🔢", hint: "01, 02, 03 sur une ligne" },
  { type: "chat", label: "Conversation", icon: "💬", hint: "Une discussion dessinée" },
  { type: "cta", label: "Bandeau final", icon: "🎯", hint: "Fond sombre et bouton" },
  { type: "divider", label: "Espace", icon: "➖", hint: "Respiration ou ligne" },
  { type: "signature", label: "Signature", icon: "✍️", hint: "Le mot de la fin" },
];

let seq = 0;
/** Un identifiant de bloc : unique dans le design, stable une fois créé. */
export const blockId = (): string => `b${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Un bloc neuf, prêt à afficher : jamais vide, pour qu'on voie tout de suite ce qu'il fait. */
export function newBlock(type: BlockType): Block {
  const id = blockId();
  switch (type) {
    case "header":
      return { id, type, logo: "tim", logoUrl: "", logoSize: "medium", layout: "split", right: "text", note: "Nouveauté", photoUrl: "", photoShape: "round", photoSize: "medium", buttonLabel: "Se connecter", buttonUrl: "https://", tint: "#ffffff" };
    case "hero":
      return { id, type, tint: "#e2e9ff", pill: "✨ Nouveau", title: "Un grand titre\nqui donne envie.", text: "Une phrase, pas plus, pour dire l'essentiel.", buttonLabel: "Découvrir", buttonUrl: "https://", imageUrl: "", imagePosition: "below", align: "left" };
    case "heading":
      return { id, type, eyebrow: "Sur-titre", title: "Un titre de section", align: "left" };
    case "text":
      return { id, type, text: "Votre texte. **Gras**, [un lien](https://) et {{prenom}} sont acceptés.", align: "left", size: "normal" };
    case "image":
      return { id, type, url: "", alt: "", link: "", width: 100, align: "center", rounded: true };
    case "button":
      return { id, type, label: "En savoir plus", url: "https://", align: "left", style: "dark" };
    case "tiles":
      return {
        id,
        type,
        tiles: [
          { icon: "🏗️", title: "Premier atout", text: "Une ligne courte.", color: "#e2e9ff" },
          { icon: "📎", title: "Deuxième atout", text: "Une ligne courte.", color: "#f5f7ff" },
          { icon: "👥", title: "Troisième atout", text: "Une ligne courte.", color: "#e3f4ea" },
        ],
      };
    case "cards":
      return {
        id,
        type,
        cards: [
          { tag: "📱 Mobile", color: "#e0303d", tint: "#e2e9ff", items: [{ text: "Premier point" }, { text: "Deuxième point" }], linkLabel: "En savoir plus", linkUrl: "https://" },
          { tag: "💻 Web", color: "#1f4fe0", tint: "#f5f7ff", items: [{ text: "Premier point" }, { text: "Deuxième point" }], linkLabel: "En savoir plus", linkUrl: "https://" },
        ],
      };
    case "steps":
      return { id, type, steps: ["Première étape", "Deuxième étape", "Troisième étape"], numberStyle: "text", numberFormat: "padded", numberSize: "small", numberColor: "", tint: "#f5f7ff", dividers: true };
    case "chat":
      return {
        id,
        type,
        title: "Chantier Les Terrasses",
        subtitle: "6 membres",
        icon: "🏗️",
        status: "● En ligne",
        statusColor: "#17603a",
        statusTint: "#e3f4ea",
        typing: false,
        typingWho: "",
        messages: [
          { who: "Karim · Chef de chantier", text: "Dalle coulée ce matin 👍", mine: false },
          { who: "", text: "Top, voici le plan :", mine: true, file: "plan.pdf" },
        ],
      };
    case "cta":
      return { id, type, title: "Prêt à vous lancer ?", text: "Une ligne pour finir.", buttonLabel: "C'est parti", buttonUrl: "https://" };
    case "divider":
      return { id, type, space: "small", line: false };
    case "signature":
      return { id, type, text: "Une question ? Répondez à cet e-mail.\n**L'équipe TIM Management**" };
  }
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Les réglages à choix fermé, et leurs valeurs permises (le nom du champ suffit : chacun n'a qu'un sens). */
const ENUMS: Record<string, readonly unknown[]> = {
  align: ["left", "center"],
  size: ["small", "normal", "large"],
  style: ["dark", "accent", "outline"],
  width: [100, 75, 50],
  logo: ["tim", "custom", "none"],
  logoSize: ["small", "medium", "large"],
  layout: ["split", "center"],
  right: ["text", "photo", "button", "none"],
  photoShape: ["round", "rounded"],
  photoSize: ["small", "medium", "large"],
  imagePosition: ["below", "right"],
  numberStyle: ["text", "filled", "ring"],
  numberFormat: ["padded", "plain"],
  numberSize: ["small", "medium", "large"],
  space: ["small", "large"],
};

/** Les champs de couleur : ils vont tels quels dans le style de l'e-mail, donc une vraie couleur ou rien. */
const COLOR_FIELDS = new Set(["tint", "color", "statusColor", "statusTint", "numberColor"]);
/** Les couleurs qui peuvent rester vides (vide = celle du style). */
const OPTIONAL_COLORS = new Set(["numberColor"]);

/** Le modèle d'un élément de liste, par nom de liste. */
const LIST_ITEMS: Record<string, unknown> = {
  tiles: { icon: "", title: "", text: "", color: "#f5f7ff" },
  cards: { tag: "", color: "#1f4fe0", tint: "#f5f7ff", items: [], linkLabel: "", linkUrl: "" },
  items: { text: "", url: "" },
  messages: { who: "", text: "", mine: false, file: "" },
  steps: "",
};
const MAX_LIST = 12;
/** La longueur d'un texte de bloc : l'éditeur bloque la saisie à cette limite, la relecture coupe le reste. */
export const MAX_TEXT = 4000;

/**
 * Une valeur conformée à son modèle (la valeur par défaut du même champ) : même
 * type, valeur permise, couleur valide, texte borné ; sinon le modèle. Les champs
 * inconnus disparaissent. C'est ce qui rend sûr un design venu de la base ou du
 * navigateur : le moteur de rendu ne reçoit que des valeurs attendues.
 */
function conform(value: unknown, model: unknown, key: string): unknown {
  if (Array.isArray(model)) {
    const item = LIST_ITEMS[key];
    return Array.isArray(value) && item !== undefined ? value.slice(0, MAX_LIST).map((v) => conform(v, item, key)) : model;
  }
  if (model !== null && typeof model === "object") {
    const src = value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
    return Object.fromEntries(Object.entries(model).map(([k, m]) => [k, conform(src[k], m, k)]));
  }
  if (typeof value !== typeof model) return model;
  if (ENUMS[key] && !ENUMS[key].includes(value)) return model;
  if (COLOR_FIELDS.has(key) && !HEX.test(value as string) && !(value === "" && OPTIONAL_COLORS.has(key))) return model;
  return typeof value === "string" ? value.slice(0, MAX_TEXT) : value;
}

/** Un design lu en base ou reçu du navigateur : blocs inconnus écartés, chaque réglage conformé à son modèle. */
export function normalizeDesign(raw: unknown): Design {
  const d = (raw && typeof raw === "object" ? raw : {}) as { theme?: Partial<Theme>; blocks?: unknown[] };
  const color = (v: unknown, fallback: string) => (typeof v === "string" && HEX.test(v) ? v : fallback);
  const radii = (d.theme?.radii ?? {}) as Partial<Record<RadiusKey, unknown>>;
  const known = new Set<unknown>(BLOCK_CATALOG.map((b) => b.type));
  // Deux blocs ne partagent jamais un identifiant : l'éditeur agirait sur les deux à la fois.
  const seen = new Set<string>();
  return {
    theme: {
      accent: color(d.theme?.accent, DEFAULT_THEME.accent),
      dark: color(d.theme?.dark, DEFAULT_THEME.dark),
      background: color(d.theme?.background, DEFAULT_THEME.background),
      logoUrl: typeof d.theme?.logoUrl === "string" && /^https?:\/\/[^\s"'<>]+$/.test(d.theme.logoUrl) ? d.theme.logoUrl : "",
      radii: Object.fromEntries(
        RADIUS_ELEMENTS.map((el) => {
          const v = radii[el.key];
          return [el.key, typeof v === "string" && v in el.px ? v : DEFAULT_RADII[el.key]];
        }),
      ) as Radii,
    },
    blocks: (Array.isArray(d.blocks) ? d.blocks : [])
      .filter((b): b is { type: BlockType; id?: unknown } => Boolean(b) && typeof b === "object" && known.has((b as { type?: unknown }).type))
      .slice(0, 80)
      .map((b) => {
        const id = typeof b.id === "string" && /^[\w-]{1,40}$/.test(b.id) && !seen.has(b.id) ? b.id : blockId();
        seen.add(id);
        return { ...(conform(b, newBlock(b.type), "") as Block), id };
      }),
  };
}
