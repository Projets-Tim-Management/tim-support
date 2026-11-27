import type { ReactElement } from "react";

/**
 * Les visages de l'équipe d'agents IA — des portraits ILLUSTRÉS en aplats
 * (style « avatar vectoriel » : cheveux, yeux soulignés avec reflets, joues,
 * lèvres), un même gabarit pour tous. Chaque personne a son physique (coiffure,
 * teint, yeux) et garde la touche de son métier : un accessoire et la couleur
 * de son vêtement.
 *
 * Couleurs : le fond et le vêtement viennent des jetons de la charte (ils
 * suivent le thème) ; la peau, les cheveux et les yeux sont des couleurs
 * d'illustration, fixes par nature.
 *
 * Server-safe : de simples fonctions qui rendent un <svg>.
 */

export const PORTRAITS = ["chef-sea", "stratege", "redacteur", "directeur-artistique", "controleur", "meta-ads", "google-ads", "chatgpt-ads", "mesure", "chef-seo", "seo-analyste", "seo-concurrence", "seo-contenu", "seo-visibilite-ia", "seo-technique", "seo-autorite", "seo-reseaux", "pipeline", "conversion", "chef-com", "essais", "clients"] as const;
export type PortraitKey = (typeof PORTRAITS)[number];

export const PORTRAIT_LABELS: Record<PortraitKey, string> = {
  "chef-sea": "Directeur SEA — cheveux bruns bouclés courts, t-shirt gris",
  stratege: "Stratège — cheveux courts, lunettes",
  redacteur: "Rédactrice — longs cheveux roux, plume",
  "directeur-artistique": "Directeur artistique — barbe, béret",
  controleur: "Contrôleuse — cheveux bouclés, loupe",
  "meta-ads": "Cheffe Meta Ads — chignon blond, cible",
  "google-ads": "Chef Google Ads — cheveux noirs, clé des mots-clés",
  "chatgpt-ads": "Cheffe ChatGPT Ads — carré lisse, bulle de dialogue",
  mesure: "Mesure & data — cheveux bouclés courts, graphique",
  "chef-seo": "Directeur SEO & GEO — cheveux et barbe poivre et sel, lunettes connectées",
  "seo-analyste": "Analyste de bout en bout — queue-de-cheval, entonnoir",
  "seo-concurrence": "Concurrence — cheveux courts en brosse, jumelles",
  "seo-contenu": "Contenu — carré frangé, pile de pages",
  "seo-visibilite-ia": "Visibilité IA — cheveux poivre et sel ondulés, étincelle",
  "seo-technique": "Technique — crâne rasé, barbe courte, clé à molette",
  "seo-autorite": "Autorité — longs cheveux ondulés, maillons de chaîne",
  "seo-reseaux": "Réseaux & vidéo — coupe courte à mèche, bouton lecture",
  pipeline: "Pipeline & relances — cheveux courts en brosse, flèche de relance",
  conversion: "Conversion — queue-de-cheval, curseur qui clique",
  "chef-com": "Directeur commercial — cheveux gominés en arrière, costume-cravate",
  essais: "Essais — carré frangé, sablier",
  clients: "Rétention & clients — cheveux en arrière, cœur",
};

type Look = {
  /** Fond et vêtement : jetons de la charte. */
  main: string;
  bg: string;
  skin: string;
  skinShade: string;
  hair: string;
  hairDark: string;
  iris: string;
  lips: string;
  /** Lèvres dessinées (vrai) ou simple sourire (faux). */
  lipstick: boolean;
  freckles: boolean;
  /** Un trait d'eye-liner prolongé au coin de l'œil. */
  liner: boolean;
};

const LOOKS: Record<PortraitKey, Look> = {
  "chef-sea": { main: "var(--tim-primary)", bg: "var(--tim-primary-light)", skin: "#f7d5bf", skinShade: "#e2a78c", hair: "#7a5238", hairDark: "#543520", iris: "#5f87a8", lips: "#c98372", lipstick: false, freckles: false, liner: false },
  stratege: { main: "var(--tim-indigo)", bg: "var(--tim-indigo-bg)", skin: "#f3c7a6", skinShade: "#dc9a78", hair: "#6b4a32", hairDark: "#3e2a1c", iris: "#4f6b8a", lips: "#c7765f", lipstick: false, freckles: false, liner: false },
  redacteur: { main: "var(--tim-teal)", bg: "var(--tim-teal-bg)", skin: "#f6cfb3", skinShade: "#e3a07f", hair: "#b5532f", hairDark: "#7c3518", iris: "#3f7a52", lips: "#cf5b4f", lipstick: true, freckles: true, liner: true },
  "directeur-artistique": { main: "var(--tim-amber)", bg: "var(--tim-amber-bg)", skin: "#a8704c", skinShade: "#875337", hair: "#231a16", hairDark: "#140e0b", iris: "#3b2416", lips: "#8a4a35", lipstick: false, freckles: false, liner: false },
  controleur: { main: "var(--tim-green)", bg: "var(--tim-green-bg)", skin: "#c88d64", skinShade: "#a86d48", hair: "#2b1d17", hairDark: "#1a110d", iris: "#4a2c1a", lips: "#b8534a", lipstick: true, freckles: false, liner: true },
  "meta-ads": { main: "var(--tim-blue)", bg: "var(--tim-blue-bg)", skin: "#f5c9a8", skinShade: "#e09a76", hair: "#d9b26a", hairDark: "#a8823f", iris: "#5b7fa3", lips: "#d0605a", lipstick: true, freckles: false, liner: true },
  "google-ads": { main: "var(--tim-sky)", bg: "var(--tim-sky-bg)", skin: "#e8b48e", skinShade: "#c98a62", hair: "#1f1a18", hairDark: "#0f0c0b", iris: "#3b2a1f", lips: "#b9725c", lipstick: false, freckles: false, liner: false },
  "chatgpt-ads": { main: "var(--tim-purple)", bg: "var(--tim-purple-bg)", skin: "#dba27b", skinShade: "#bb7d57", hair: "#2a1e1a", hairDark: "#160f0d", iris: "#4b3020", lips: "#b5434a", lipstick: true, freckles: false, liner: true },
  mesure: { main: "var(--tim-slate)", bg: "var(--tim-slate-bg)", skin: "#9c6646", skinShade: "#7d4c31", hair: "#2a1c15", hairDark: "#18100c", iris: "#2f1d12", lips: "#8a4a35", lipstick: false, freckles: false, liner: false },
  "seo-contenu": { main: "var(--tim-teal)", bg: "var(--tim-teal-bg)", skin: "#e9b896", skinShade: "#cf9270", hair: "#7a4a2a", hairDark: "#4f2e18", iris: "#5b4630", lips: "#c4615a", lipstick: true, freckles: false, liner: true },
  "seo-concurrence": { main: "var(--tim-gray)", bg: "var(--tim-gray-bg)", skin: "#d9a07a", skinShade: "#b97d58", hair: "#2b211c", hairDark: "#17110e", iris: "#3a2a1e", lips: "#a8644f", lipstick: false, freckles: false, liner: false },
  "seo-analyste": { main: "var(--tim-red)", bg: "var(--tim-red-bg)", skin: "#f2c6a4", skinShade: "#dc9a78", hair: "#3b2a22", hairDark: "#231812", iris: "#4a6b8a", lips: "#c75a52", lipstick: true, freckles: true, liner: false },
  "seo-autorite": { main: "var(--tim-amber)", bg: "var(--tim-amber-bg)", skin: "#f1c3a1", skinShade: "#d9977a", hair: "#a0662e", hairDark: "#6e4219", iris: "#3f6b4f", lips: "#c95f57", lipstick: true, freckles: false, liner: true },
  "seo-reseaux": { main: "var(--tim-purple)", bg: "var(--tim-purple-bg)", skin: "#c58c66", skinShade: "#a56c48", hair: "#1e1714", hairDark: "#0f0b09", iris: "#3a2618", lips: "#b5525a", lipstick: true, freckles: false, liner: true },
  "seo-technique": { main: "var(--tim-green)", bg: "var(--tim-green-bg)", skin: "#b07a55", skinShade: "#8f5d3c", hair: "#2a201b", hairDark: "#17110e", iris: "#3b2a1e", lips: "#94523f", lipstick: false, freckles: false, liner: false },
  "seo-visibilite-ia": { main: "var(--tim-indigo)", bg: "var(--tim-indigo-bg)", skin: "#e3ad88", skinShade: "#c48a64", hair: "#8a8580", hairDark: "#5c5854", iris: "#3d5a73", lips: "#b06a58", lipstick: false, freckles: false, liner: false },
  "chef-seo": { main: "var(--tim-rose)", bg: "var(--tim-rose-bg)", skin: "#e6b892", skinShade: "#c58f69", hair: "#6f6a68", hairDark: "#332d2b", iris: "#4b3626", lips: "#b0705c", lipstick: false, freckles: false, liner: false },
  pipeline: { main: "var(--tim-teal)", bg: "var(--tim-teal-bg)", skin: "#c99a74", skinShade: "#a87953", hair: "#6b4a2f", hairDark: "#45301c", iris: "#3d5a73", lips: "#a8644f", lipstick: false, freckles: true, liner: false },
  "chef-com": { main: "var(--tim-green)", bg: "var(--tim-green-bg)", skin: "#f0c29c", skinShade: "#d3946c", hair: "#a9793f", hairDark: "#74491f", iris: "#4f7f9c", lips: "#b8685a", lipstick: false, freckles: false, liner: false },
  essais: { main: "var(--tim-sky)", bg: "var(--tim-sky-bg)", skin: "#f3cfb2", skinShade: "#dca582", hair: "#b5653a", hairDark: "#7f4222", iris: "#4f7a4f", lips: "#cf6a60", lipstick: true, freckles: true, liner: false },
  clients: { main: "var(--tim-red)", bg: "var(--tim-red-bg)", skin: "#a8724f", skinShade: "#87553a", hair: "#1c1410", hairDark: "#0c0806", iris: "#3a2a1c", lips: "#8e5040", lipstick: false, freckles: false, liner: false },
  conversion: { main: "var(--tim-amber)", bg: "var(--tim-amber-bg)", skin: "#f0c8a8", skinShade: "#d89f7e", hair: "#1f1916", hairDark: "#0f0c0b", iris: "#4a3a2a", lips: "#c4615a", lipstick: true, freckles: false, liner: true },
};

const INK = "#1d1715";
const WHITE = "#ffffff";
const METAL = "#2f2b2a";

/* ─── Coiffures : l'arrière (sous le visage) et le devant (par-dessus) ───── */

type Hair = { back?: (l: Look) => ReactElement; front: (l: Look) => ReactElement };

const HAIR: Partial<Record<PortraitKey, Hair>> & Record<"chef-sea" | "stratege" | "redacteur" | "directeur-artistique" | "controleur", Hair> = {
  // Mark : boucles serrées très courtes, frange droite posée haut sur le front.
  "chef-sea": {
    front: (l) => (
      <g>
        <path d="M35.5 46 C33 27 45 17 60 17 C75 17 87 27 84.5 46 C83.5 41 82 38 80 36 C74 33.5 67 33 60 33 C53 33 46 33.5 40 36 C38 38 36.5 41 35.5 46 Z" fill={l.hair} />
        <g fill={l.hair}>
          {[
            [40, 29],
            [46, 22.5],
            [54, 18.5],
            [63, 18.2],
            [72, 21.5],
            [79, 28],
            [42.5, 35],
            [49, 33.6],
            [55.5, 34.2],
            [62, 33.4],
            [68.5, 34.2],
            [75.5, 34.6],
          ].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="4.4" />
          ))}
        </g>
        <path d="M44 27 q3 -3.4 6 0 M53 23.5 q3 -3.4 6 0 M62 24 q3 -3.4 6 0 M70 27.5 q3 -3.4 6 0 M47 32 q2.6 -3 5.2 0 M56.5 30.4 q2.6 -3 5.2 0 M66 31.6 q2.6 -3 5.2 0" fill="none" stroke={l.hairDark} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    ),
  },
  // Cheveux courts, une petite houppe.
  stratege: {
    front: (l) => (
      <g>
        <path d="M35 47 C33 28 45 17 61 17 C77 17 88 28 85 47 C82 37 74 31 64 31 C58 26 50 26 45 30 C40 34 37 40 35 47 Z" fill={l.hair} />
        <path d="M50 22 C56 18 66 18 72 22" fill="none" stroke={l.hairDark} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    ),
  },
  // Longs cheveux roux, raie au milieu, qui tombent sur les épaules.
  redacteur: {
    back: (l) => <path d="M29 52 C27 28 42 15 60 15 C78 15 93 28 91 52 L95 100 L25 100 Z" fill={l.hairDark} />,
    front: (l) => (
      <g>
        <path d="M35 50 C35 30 46 19 60 19 C74 19 85 30 85 50 C82 38 72 29 61 27 C61 33 58 40 52 44 C46 47 40 48 35 50 Z" fill={l.hair} />
        <path d="M85 50 C87 62 88 74 86 86 L80 86 C82 72 81 60 78 52 Z" fill={l.hair} />
        <path d="M35 50 C33 62 32 74 34 86 L40 86 C38 72 39 60 42 52 Z" fill={l.hair} />
        <path d="M61 22 C61 27 60 31 58 35" fill="none" stroke={l.hairDark} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    ),
  },
  // Cheveux très courts, presque rasés (le béret les couvre).
  "directeur-artistique": {
    front: (l) => <path d="M36 46 C35 32 45 24 60 24 C75 24 85 32 84 46 C80 38 72 34 60 34 C48 34 40 38 36 46 Z" fill={l.hair} />,
  },
  // Cheveux bouclés en volume.
  controleur: {
    back: (l) => (
      <g fill={l.hairDark}>
        <circle cx="40" cy="30" r="14" />
        <circle cx="60" cy="21" r="16" />
        <circle cx="80" cy="30" r="14" />
        <circle cx="33" cy="49" r="12" />
        <circle cx="87" cy="49" r="12" />
        <circle cx="34" cy="66" r="10" />
        <circle cx="86" cy="66" r="10" />
      </g>
    ),
    front: (l) => (
      <g fill={l.hair}>
        <circle cx="45" cy="31" r="7" />
        <circle cx="54" cy="26" r="7.5" />
        <circle cx="64" cy="26" r="7.5" />
        <circle cx="73" cy="30" r="7" />
        <circle cx="39" cy="38" r="5.5" />
        <circle cx="80" cy="37" r="5.5" />
      </g>
    ),
  },
};

/* Coiffures des chefs de canal et de la mesure */
Object.assign(HAIR, {
  // Chignon blond haut, mèches dégagées.
  "meta-ads": {
    front: (l: Look) => (
      <g>
        <circle cx="60" cy="16" r="9.5" fill={l.hair} />
        <path d="M35 49 C34 30 46 20 60 20 C74 20 86 30 85 49 C81 38 72 31 60 30 C48 31 39 38 35 49 Z" fill={l.hair} />
        <path d="M50 22 C55 19 65 19 70 22" fill="none" stroke={l.hairDark} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    ),
  },
  // Cheveux noirs courts, coiffés sur le côté.
  "google-ads": {
    front: (l: Look) => (
      <g>
        <path d="M35 46 C33 27 46 17 62 18 C77 19 87 29 85 45 C80 35 70 30 56 31 C48 32 40 37 35 46 Z" fill={l.hair} />
        <path d="M40 34 C48 26 60 23 72 25" fill="none" stroke={l.hairDark} strokeWidth="1.2" strokeLinecap="round" />
      </g>
    ),
  },
  // Carré lisse brun, raie sur le côté.
  "chatgpt-ads": {
    back: (l: Look) => <path d="M29 52 C27 28 42 16 60 16 C78 16 93 28 91 52 L92 82 L28 82 Z" fill={l.hairDark} />,
    front: (l: Look) => (
      <g>
        <path d="M35 50 C35 30 46 19 60 19 C74 19 85 30 85 50 C82 38 74 30 52 28 C47 36 42 43 35 50 Z" fill={l.hair} />
        <path d="M85 50 C87 60 87 70 85 80 L80 80 C82 70 81 60 78 52 Z" fill={l.hair} />
        <path d="M35 50 C33 60 33 70 35 80 L40 80 C38 70 39 60 42 52 Z" fill={l.hair} />
      </g>
    ),
  },
  // Cheveux châtains coiffés en arrière, un peu de volume sur le dessus.
  clients: {
    front: (l: Look) => (
      <g>
        <path d="M35 47 C33 27 46 16 62 16 C78 16 88 27 85 46 C82 36 76 30 66 28 C58 27 48 29 42 34 C38 38 36 42 35 47 Z" fill={l.hair} />
        <path d="M46 25 C54 20 66 19 75 23 M48 30 C56 25 66 24 74 27" fill="none" stroke={l.hairDark} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    ),
  },
  // Sergey : cheveux poivre et sel ondulés, tempes dégagées et plus claires.
  "chef-seo": {
    front: (l: Look) => (
      <g>
        <path d="M35 49 C32 30 43 16.5 61 16 C79 16.5 88 30 85 49 C84.6 43 83.6 39.5 81.5 36.5 C78.5 37 77.5 31.5 72 30.5 C67 29.5 64 33 58 31.5 C52 30 49 32 45 33 C41.5 34 41.5 37 38.5 36.5 C36.4 39.5 35.4 43 35 49 Z" fill={l.hair} />
        <path d="M35 49 C34.4 42 35.4 37 38 33 L39.6 36.5 C37 40 36 44 35.8 50 Z M85 49 C85.6 42 84.6 37 82 33 L80.4 36.5 C83 40 84 44 84.2 50 Z" fill="#b9b3af" />
        <path d="M44 25 C49 19.5 56 24 60 20.5 C65 17.5 72 20 76 25 M42 31 C47 25.5 54 29 59 25.5 C65 22.5 71 24.5 76 30" fill="none" stroke="#b9b3af" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M48 22.5 C54 18.5 64 18 70 21" fill="none" stroke={l.hairDark} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    ),
  },
  // Jordan : cheveux gominés, plaqués en arrière, raie sur le côté.
  "chef-com": {
    front: (l: Look) => (
      <g>
        <path d="M35.2 49 C32 29 43 15 61 14.5 C80 14 89 29 84.8 49 C84.4 41.5 82 36 78 32.5 C72 28.5 64 27.5 55 28.5 C47 29.5 41.5 33 38.6 38 C36.8 41 35.8 45 35.2 49 Z" fill={l.hair} />
        <path d="M46 30.5 C47 24 53 18.5 62 17 M53 28.6 C55.5 22.5 62 18.5 70 18.6 M61 28 C64 23 70 20.5 76 21.8 M69 29 C72 25.6 76 24.4 80.5 25.8 M76 31.6 C78.4 29.8 80.8 29.8 83 31" fill="none" stroke={l.hairDark} strokeWidth="1.1" strokeLinecap="round" />
        <path d="M42 33 C43 26 48 20.5 54 18" fill="none" stroke="#d9b277" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    ),
  },
  // Longs cheveux ondulés, raie sur le côté.
  "seo-autorite": {
    back: (l: Look) => <path d="M28 52 C24 28 42 15 60 15 C80 15 96 28 92 52 C95 64 92 76 88 84 L32 84 C28 76 25 64 28 52 Z" fill={l.hairDark} />,
    front: (l: Look) => (
      <g>
        <path d="M34 50 C32 30 44 18 58 18 C74 17 88 28 86 50 C82 38 74 30 64 28 C56 34 44 38 34 50 Z" fill={l.hair} />
        <path d="M86 50 C90 60 88 72 84 82 L79 82 C83 72 83 60 80 52 Z M34 50 C30 60 32 72 36 82 L41 82 C37 72 37 60 40 52 Z" fill={l.hair} />
      </g>
    ),
  },
  // Crâne rasé (une ombre de cheveux) et une barbe courte.
  // Coupe courte à la garçonne, une longue mèche sur le côté.
  "seo-reseaux": {
    front: (l: Look) => (
      <g>
        <path d="M35 48 C33 28 46 17 61 17 C77 17 88 28 85 46 C83 38 79 33 73 30 C66 36 54 40 42 40 C39 42 37 45 35 48 Z" fill={l.hair} />
        <path d="M73 30 C78 36 82 42 85 46" fill="none" stroke={l.hairDark} strokeWidth="1.2" strokeLinecap="round" />
      </g>
    ),
  },
  "seo-technique": {
    front: (l: Look) => (
      <g>
        <path d="M37 42 C37 28 47 20 60 20 C73 20 83 28 83 42 C79 33 71 29 60 29 C49 29 41 33 37 42 Z" fill={l.hair} opacity="0.55" />
        <path d="M40 62 C41 76 50 84 60 84 C70 84 79 76 80 62 C76 70 69 74 60 74 C51 74 44 70 40 62 Z" fill={l.hair} />
      </g>
    ),
  },
  // Cheveux poivre et sel, courts et ondulés sur le dessus.
  "seo-visibilite-ia": {
    front: (l: Look) => (
      <g>
        <path d="M35 46 C33 29 45 18 60 18 C75 18 87 29 85 46 C83 39 79 34 73 32 C69 35 64 33 60 30 C56 33 51 35 46 32 C41 35 37 40 35 46 Z" fill={l.hair} />
        <path d="M44 26 C48 23 52 24 55 27 M58 23 C62 21 66 22 69 25 M70 27 C74 26 77 28 79 31" fill="none" stroke={l.hairDark} strokeWidth="1.2" strokeLinecap="round" />
      </g>
    ),
  },
  // Carré court avec une frange droite.
  "seo-contenu": {
    back: (l: Look) => <path d="M30 50 C28 28 43 16 60 16 C77 16 92 28 90 50 L90 74 L30 74 Z" fill={l.hairDark} />,
    front: (l: Look) => (
      <g>
        <path d="M35 46 C34 28 46 19 60 19 C74 19 86 28 85 46 L85 44 C79 41 70 40 60 40 C50 40 41 41 35 44 Z" fill={l.hair} />
        <path d="M85 46 C87 56 87 66 85 74 L80 74 C82 66 81 56 79 48 Z M35 46 C33 56 33 66 35 74 L40 74 C38 66 39 56 41 48 Z" fill={l.hair} />
      </g>
    ),
  },
  // Cheveux courts en brosse.
  "seo-concurrence": {
    front: (l: Look) => <path d="M36 44 C35 30 45 21 60 21 C75 21 85 30 84 44 C80 36 72 31 60 31 C48 31 40 36 36 44 Z M44 24 v-3 M50 22 v-3.5 M56 21 v-4 M62 21 v-4 M68 22 v-3.5 M74 24 v-3" fill={l.hair} stroke={l.hair} strokeWidth="2.4" strokeLinecap="round" />,
  },
  // Queue-de-cheval haute, frange dégagée.
  "seo-analyste": {
    back: (l: Look) => <path d="M78 22 C96 24 100 44 94 66 C92 74 86 78 82 74 C88 60 88 40 76 30 Z" fill={l.hairDark} />,
    front: (l: Look) => (
      <g>
        <path d="M35 48 C34 29 46 18 61 18 C76 18 87 29 85 48 C81 37 73 31 62 30 C51 30 41 36 35 48 Z" fill={l.hair} />
        <path d="M48 23 C55 19 66 19 73 23" fill="none" stroke={l.hairDark} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    ),
  },
  // Cheveux bouclés courts.
  mesure: {
    front: (l: Look) => (
      <g fill={l.hair}>
        <circle cx="44" cy="31" r="6" />
        <circle cx="52" cy="26" r="6.5" />
        <circle cx="61" cy="24" r="6.5" />
        <circle cx="70" cy="26" r="6.5" />
        <circle cx="77" cy="31" r="6" />
        <circle cx="39" cy="38" r="4.5" />
        <circle cx="81" cy="38" r="4.5" />
      </g>
    ),
  },
} satisfies Partial<Record<PortraitKey, Hair>>);

/*
 * Coiffures reprises d'un autre portrait (les couleurs les distinguent). Posées APRÈS Object.assign : un accesseur
 * dans l'objet copié serait lu pendant la copie, avant que la coiffure qu'il reprend n'existe (15/11/2026).
 */
HAIR.pipeline = HAIR["seo-concurrence"]; // la brosse courte de Guy
HAIR.conversion = HAIR["seo-analyste"]; // la queue-de-cheval d'Ana
HAIR.essais = HAIR["seo-contenu"];

/* ─── Les touches de métier ──────────────────────────────────────────────── */

const ACCESSORY: Record<PortraitKey, (l: Look) => ReactElement> = {
  // Meta Ads : une cible — viser la bonne audience.
  "meta-ads": (l) => (
    <g>
      <circle cx="80" cy="104" r="8" fill={WHITE} />
      <circle cx="80" cy="104" r="5" fill="none" stroke={l.main} strokeWidth="1.8" />
      <circle cx="80" cy="104" r="1.8" fill={l.main} />
    </g>
  ),
  // Google Ads : une clé — les mots-clés.
  "google-ads": () => (
    <g>
      <circle cx="75" cy="103" r="4.5" fill="none" stroke={WHITE} strokeWidth="2.6" />
      <path d="M79.5 103 H89 M85 103 v3.5 M88 103 v2.5" fill="none" stroke={WHITE} strokeWidth="2.6" strokeLinecap="round" />
    </g>
  ),
  // ChatGPT Ads : une bulle de dialogue — être là où l'on pose des questions.
  "chatgpt-ads": (l) => (
    <g>
      <path d="M71 97 h18 a3 3 0 0 1 3 3 v8 a3 3 0 0 1 -3 3 h-10 l-5 4 v-4 h-3 a3 3 0 0 1 -3 -3 v-8 a3 3 0 0 1 3 -3 z" fill={WHITE} />
      <circle cx="76" cy="104" r="1.3" fill={l.main} />
      <circle cx="80" cy="104" r="1.3" fill={l.main} />
      <circle cx="84" cy="104" r="1.3" fill={l.main} />
    </g>
  ),
  // Mesure & data : un graphique en secteurs — ce qui revient à chaque canal.
  mesure: (l) => (
    <g>
      <circle cx="80" cy="104" r="8" fill={WHITE} />
      <path d="M80 104 V96 A8 8 0 0 1 87.6 106.5 Z" fill={l.main} />
    </g>
  ),
  // Le directeur SEA : une étoile — il mène l'équipe.
  "chef-sea": () => <path d="M82 100 l2.2 4.5 5 .7 -3.6 3.5 .9 5 -4.5-2.4 -4.5 2.4 .9-5 -3.6-3.5 5-.7z" fill={WHITE} />,
  // L'autorité : deux maillons de chaîne — les liens que d'autres sites font vers TIM.
  "seo-autorite": () => (
    <g fill="none" stroke={WHITE} strokeWidth="2.6">
      <rect x="70" y="100" width="12" height="7" rx="3.5" transform="rotate(-35 76 103.5)" />
      <rect x="78" y="105" width="12" height="7" rx="3.5" transform="rotate(-35 84 108.5)" />
    </g>
  ),
  // La technique : une clé à molette — réparer ce qui bloque.
  // Le pipeline : une flèche qui revient — la relance.
  pipeline: () => (
    <g fill="none" stroke={WHITE} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M86 103 A7.5 7.5 0 1 1 82.5 97" />
      <path d="M80 94 L83.5 97.5 L79.5 100" />
    </g>
  ),
  // La conversion : un curseur qui clique.
  conversion: () => (
    <g>
      <path d="M75 95 L75 112 L79.5 107.5 L83 114.5 L86.5 113 L83 106 L89 106 Z" fill={WHITE} stroke={WHITE} strokeWidth="1" strokeLinejoin="round" />
    </g>
  ),
  // Le directeur commercial : une flèche qui monte, en épingle au revers — le MRR.
  "chef-com": () => <path d="M78 113 L84 106.5 L87.4 109.6 L94 102 M89.4 102 H94 V106.6" fill="none" stroke="#f2c14e" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />,
  // Les essais : un sablier — l'essai a une date de décision.
  essais: () => (
    <g fill="none" stroke={WHITE} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M74 97 H88 M74 113 H88 M76 97 C76 103 86 103 86 105 C86 107 76 107 76 113 M86 97 C86 103 76 103 76 105" />
    </g>
  ),
  // La rétention : un cœur — garder les clients.
  clients: () => <path d="M81 112 C72 106 72 98 76.5 97 C79 96.5 80.5 98.5 81 100 C81.5 98.5 83 96.5 85.5 97 C90 98 90 106 81 112 Z" fill={WHITE} />,
  // Les réseaux et la vidéo : un bouton lecture.
  "seo-reseaux": (l) => (
    <g>
      <rect x="70" y="98" width="20" height="14" rx="4" fill={WHITE} />
      <path d="M77.5 101.5 L84.5 105 L77.5 108.5 Z" fill={l.main} />
    </g>
  ),
  "seo-technique": () => (
    <g>
      <path d="M74 112 L85 101" stroke={WHITE} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M83 96 a5.5 5.5 0 1 0 6 6 l-3.2 -0.4 -2.4 -2.4 z" fill={WHITE} />
    </g>
  ),
  // La visibilité dans les IA : une étincelle — ce que les IA font apparaître.
  "seo-visibilite-ia": () => (
    <g>
      <path d="M80 96 C81 102 83 104 89 105 C83 106 81 108 80 114 C79 108 77 106 71 105 C77 104 79 102 80 96 Z" fill={WHITE} />
      <path d="M90 96 C90.4 98 91 98.6 93 99 C91 99.4 90.4 100 90 102 C89.6 100 89 99.4 87 99 C89 98.6 89.6 98 90 96 Z" fill={WHITE} />
    </g>
  ),
  // Le contenu : une pile de pages.
  "seo-contenu": () => (
    <g>
      <rect x="73" y="99" width="15" height="13" rx="1.5" fill={WHITE} />
      <rect x="71" y="97" width="15" height="13" rx="1.5" fill={WHITE} stroke={METAL} strokeWidth="1" />
      <path d="M74 101 h9 M74 104 h9 M74 107 h6" stroke={METAL} strokeWidth="1.2" strokeLinecap="round" />
    </g>
  ),
  // La concurrence : des jumelles — guetter ce que font les autres.
  "seo-concurrence": () => (
    <g>
      <circle cx="75" cy="105" r="5.5" fill={WHITE} />
      <circle cx="86" cy="105" r="5.5" fill={WHITE} />
      <rect x="78" y="100" width="5" height="4" rx="1" fill={WHITE} />
      <circle cx="75" cy="105" r="2.4" fill={METAL} />
      <circle cx="86" cy="105" r="2.4" fill={METAL} />
    </g>
  ),
  // L'analyste de bout en bout : un entonnoir — des visites jusqu'au client.
  "seo-analyste": () => (
    <g>
      <path d="M71 97 H89 L82 105 V112 L78 114 V105 Z" fill={WHITE} />
    </g>
  ),
  // Le directeur SEO & GEO : des lunettes connectées (un seul verre, une branche) et une loupe — chercher, être trouvé.
  "chef-seo": () => (
    <g>
      <path d="M35 50.5 C42 46.6 50 47.6 60 50 C70 47.6 78 46.6 85 50.5" fill="none" stroke={METAL} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M56.6 52.6 L60 50 L63.4 52.6" fill="none" stroke={METAL} strokeWidth="1.4" strokeLinecap="round" />
      <rect x="74" y="44.6" width="12.5" height="5.6" rx="2" fill={METAL} />
      <rect x="71.4" y="45.2" width="5" height="4.4" rx="1" fill="#9fd3f0" stroke={METAL} strokeWidth="0.8" />
      <circle cx="79" cy="103" r="5.2" fill="none" stroke={WHITE} strokeWidth="2.6" />
      <path d="M82.8 106.8 L87.4 111.4" stroke={WHITE} strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  // Le stratège : des lunettes, et une courbe qui monte sur le pull.
  stratege: () => (
    <g>
      <rect x="40" y="48" width="19" height="14" rx="5.5" fill="none" stroke={METAL} strokeWidth="2" />
      <rect x="61" y="48" width="19" height="14" rx="5.5" fill="none" stroke={METAL} strokeWidth="2" />
      <path d="M59 53.5 h2 M40 52.5 l-4.5 -2 M80 52.5 l4.5 -2" stroke={METAL} strokeWidth="2" strokeLinecap="round" />
      <path d="M72 110 l5 -5 l4 3 l7 -8" fill="none" stroke={WHITE} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  ),
  // La rédactrice : une plume glissée derrière l'oreille, des lignes de texte.
  redacteur: () => (
    <g>
      <path d="M90 30 L98 56 L94.5 57.2 L86.5 31.2 Z" fill={METAL} />
      <path d="M98 56 L98.6 62 L94.5 57.2 Z" fill={METAL} />
      <path d="M72 102 h16 M72 108 h11" stroke={WHITE} strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  // Le directeur artistique : un béret, une palette.
  "directeur-artistique": (l) => (
    <g>
      <path d="M30 34 Q34 12 62 13 Q90 14 91 30 Q74 22 30 34 Z" fill={METAL} />
      <circle cx="63" cy="11" r="3" fill={METAL} />
      <ellipse cx="80" cy="105" rx="10" ry="7" fill={WHITE} />
      <circle cx="76" cy="104" r="2" fill={l.main} />
      <circle cx="81" cy="102" r="2" fill={INK} />
      <circle cx="85" cy="106" r="2" fill={l.main} />
    </g>
  ),
  // La contrôleuse : une loupe à la main, une coche.
  controleur: () => (
    <g>
      <circle cx="95" cy="80" r="8.5" fill="rgba(255,255,255,.35)" stroke={METAL} strokeWidth="2.8" />
      <path d="M101 86 L108 93" stroke={METAL} strokeWidth="4" strokeLinecap="round" />
      <path d="M72 104 l5 5 l10 -11" fill="none" stroke={WHITE} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  ),
};

/* ─── Les tenues et les bouches qui sortent du gabarit (les trois chefs, 25/11/2026) ───────────────────────────── */

const OUTFIT: Partial<Record<PortraitKey, (l: Look) => ReactElement>> = {
  // Le t-shirt gris, col rond.
  "chef-sea": (l) => (
    <g>
      <path d="M14 122 C18 97 38 89 60 89 C82 89 102 97 106 122 Z" fill="#8b9097" />
      <path d="M49.5 89.6 Q60 101 70.5 89.6 L68 88 H52 Z" fill={l.skin} />
      <path d="M49 90 Q60 102.4 71 90" fill="none" stroke="#6f747b" strokeWidth="2.2" />
    </g>
  ),
  // Le t-shirt noir sous une veste ouverte, au ton de son bureau.
  "chef-seo": (l) => (
    <g>
      <path d="M14 122 C18 97 38 89 60 89 C82 89 102 97 106 122 Z" fill="#26262b" />
      <path d="M50 89.6 Q60 100 70 89.6 L68 88 H52 Z" fill={l.skin} />
      <path d="M14 122 C18 99 33 91.5 48 89.6 C46 100 47 112 50 122 Z M106 122 C102 99 87 91.5 72 89.6 C74 100 73 112 70 122 Z" fill={l.main} />
    </g>
  ),
  // Le costume marine rayé, chemise blanche, cravate.
  "chef-com": (l) => (
    <g>
      <path d="M14 122 C18 97 38 89 60 89 C82 89 102 97 106 122 Z" fill="#232c45" />
      <path d="M24 118 C25 108 29 101 35 97 M34 121 C34 110 37 101 42 94.6 M96 118 C95 108 91 101 85 97 M86 98 C84 96.6 81 95 78 94.4" fill="none" stroke="#46527a" strokeWidth="0.8" />
      <path d="M47 89.8 L60 122 L73 89.8 L68 88 H52 Z" fill={WHITE} />
      <path d="M52 88 L60 97 L68 88 Z" fill={l.skinShade} />
      <path d="M47 89.4 L51.6 87 L60 97 L54 101.5 Z M73 89.4 L68.4 87 L60 97 L66 101.5 Z" fill={WHITE} stroke="#cfd4e0" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M57 97.6 H63 L64.4 101 L62.4 103.4 H57.6 L55.6 101 Z M57.8 103.4 H62.2 L65 122 H55 Z" fill="#b3272d" />
      <path d="M45.5 90 L38 99.5 L44 102 L41.5 105 L54 122 L48.8 106 Z M74.5 90 L82 99.5 L76 102 L78.5 105 L66 122 L71.2 106 Z" fill="#1a2136" />
    </g>
  ),
};

const MOUTH: Partial<Record<PortraitKey, (l: Look) => ReactElement>> = {
  // Un sourire mince, lèvres fermées.
  "chef-sea": (l) => <path d="M54 71 Q60 73.4 66 71" fill="none" stroke={l.lips} strokeWidth="2" strokeLinecap="round" />,
  // Le grand sourire du vendeur, en coin.
  "chef-com": (l) => (
    <g>
      <path d="M52.5 69.2 Q60 71.4 68 67.8 Q66.8 74.8 60.4 75.2 Q54.4 75 52.5 69.2 Z" fill={WHITE} stroke={l.lips} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M51.2 68.2 Q50.8 69.6 51.8 70.4 M69.2 66.4 Q70 67.8 69 69" fill="none" stroke={l.skinShade} strokeWidth="1.1" strokeLinecap="round" />
    </g>
  ),
};

/** Barbe : sous les traits. Le poivre et sel ras de Sergey est une ombre, pas un aplat. */
const BEARD: Partial<Record<PortraitKey, (l: Look) => ReactElement>> = {
  "directeur-artistique": (l) => <path d="M38 62 C40 77 49 84 60 84 C71 84 80 77 82 62 C78 71 72 74 60 74 C48 74 42 71 38 62 Z" fill={l.hair} />,
  "chef-seo": (l) => (
    <g>
      <path d="M37.2 58 C38.6 72 48 82 60 82 C72 82 81.4 72 82.8 58 C80.6 65 77 68.6 70 67.2 Q60 64.4 50 67.2 C43 68.6 39.4 65 37.2 58 Z" fill={l.hair} opacity="0.62" />
      <path d="M53 76.4 Q60 74.6 67 76.4 Q66 81.6 60 82 Q54 81.6 53 76.4 Z" fill="#cfcac6" opacity="0.75" />
      <path d="M53.6 70 Q60 68.2 66.4 70 Q65.4 74 60 74.2 Q54.6 74 53.6 70 Z" fill={l.skin} />
    </g>
  ),
};

/** Un œil : blanc en amande, iris, pupille, deux reflets, cil supérieur. */
function Eye({ cx, look, flip }: { cx: number; look: Look; flip?: boolean }) {
  const s = flip ? -1 : 1;
  return (
    <g transform={`translate(${cx} 55) scale(${s} 1)`}>
      <path d="M-7.5 0 Q-1 -7.5 7.5 -0.5 Q1 5.5 -7.5 0 Z" fill={WHITE} />
      <circle cx="0" cy="-0.8" r="4.3" fill={look.iris} />
      <circle cx="0" cy="-0.8" r="2.7" fill={INK} />
      <circle cx="1.3" cy="-2.3" r="1.3" fill={WHITE} />
      <circle cx="-1.3" cy="0.5" r="0.6" fill={WHITE} />
      {/* Cil supérieur ; l'eye-liner s'étire vers l'EXTÉRIEUR (x positif ici, côté tempe). */}
      <path d={look.liner ? "M-8 0.4 Q-1 -8.4 8 -0.8 L10.2 -2.6" : "M-7.8 0.3 Q-1 -8 7.8 -0.3"} fill="none" stroke={INK} strokeWidth={look.liner ? 2.1 : 1.6} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

export function Portrait({ portrait, size = 48, title }: { portrait: string | null | undefined; size?: number; title?: string }) {
  const key = (PORTRAITS as readonly string[]).includes(portrait ?? "") ? (portrait as PortraitKey) : "stratege";
  const l = LOOKS[key];
  const hair = HAIR[key]!;
  return (
    <svg className="ait-portrait" width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={title ?? PORTRAIT_LABELS[key]}>
      <defs>
        <clipPath id={`ait-clip-${key}`}>
          <circle cx="60" cy="60" r="60" />
        </clipPath>
      </defs>
      <g clipPath={`url(#ait-clip-${key})`}>
        <circle cx="60" cy="60" r="60" fill={l.bg} />
        {hair.back?.(l)}
        {/* Cou et vêtement */}
        <rect x="52" y="72" width="16" height="20" fill={l.skinShade} />
        {OUTFIT[key]?.(l) ?? (
          <g>
            <path d="M14 122 C18 97 38 89 60 89 C82 89 102 97 106 122 Z" fill={l.main} />
            <path d="M51 89 L60 99 L69 89 Z" fill={l.skin} />
          </g>
        )}
        {/* Oreilles et visage */}
        <ellipse cx="36" cy="58" rx="4.5" ry="7" fill={l.skin} />
        <ellipse cx="84" cy="58" rx="4.5" ry="7" fill={l.skin} />
        <path d="M36 50 C36 30 46 22 60 22 C74 22 84 30 84 50 C84 68 74 82 60 82 C46 82 36 68 36 50 Z" fill={l.skin} />
        {BEARD[key]?.(l)}
        {/* Sourcils */}
        <path d="M42 45.5 Q48.5 40.8 56 43.6 L55.6 45 Q48.5 43.2 42.6 46.8 Z" fill={l.hairDark} />
        <path d="M78 45.5 Q71.5 40.8 64 43.6 L64.4 45 Q71.5 43.2 77.4 46.8 Z" fill={l.hairDark} />
        <Eye cx={49.5} look={l} flip />
        <Eye cx={70.5} look={l} />
        {/* Joues et taches de rousseur */}
        <ellipse cx="44.5" cy="65" rx="4.5" ry="2.8" fill={l.skinShade} opacity="0.35" />
        <ellipse cx="75.5" cy="65" rx="4.5" ry="2.8" fill={l.skinShade} opacity="0.35" />
        {l.freckles && (
          <g fill={l.skinShade} opacity="0.8">
            {[
              [42.5, 62.5],
              [45.5, 64],
              [48.5, 62.5],
              [44, 66],
              [71.5, 62.5],
              [74.5, 64],
              [77.5, 62.5],
              [76, 66],
            ].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="0.7" />
            ))}
          </g>
        )}
        {/* Nez */}
        <path d="M60.5 55 C59.5 60 58 62.5 57.5 64 C59 65.6 61.5 65.6 63 64" fill="none" stroke={l.skinShade} strokeWidth="1.3" strokeLinecap="round" />
        {/* Bouche */}
        {MOUTH[key] ? (
          MOUTH[key](l)
        ) : l.lipstick ? (
          <g>
            <path d="M53.5 70.5 Q57 68.6 60 69.8 Q63 68.6 66.5 70.5 Q60 76 53.5 70.5 Z" fill={l.lips} />
            <path d="M53.5 70.5 Q60 72.4 66.5 70.5" fill="none" stroke={INK} strokeOpacity="0.35" strokeWidth="0.7" />
          </g>
        ) : (
          <path d="M54.5 70 Q60 74.5 65.5 70" fill="none" stroke={key === "directeur-artistique" ? "#c98a6e" : l.lips} strokeWidth="2" strokeLinecap="round" />
        )}
        {hair.front(l)}
        {ACCESSORY[key](l)}
      </g>
    </svg>
  );
}
