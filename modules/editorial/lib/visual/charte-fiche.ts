/**
 * LE VISUEL DES FICHES MÉTIER (décision du 20/11/2026) : la direction le crée dans Claude Design,
 * charte « Fiches métiers — C Plein cadre ». Le support fournit le prompt (le texte de la
 * direction mot pour mot, seul le bloc « À REMPLIR » est rempli avec les données de la fiche),
 * puis le texte alternatif et la légende à pré-remplir. Pur (testé).
 *
 * Les variables et ce qu'elles décident (texte de la direction) :
 *  - H1 : le texte du titre et sa taille (112, 96 ou 84 px) ;
 *  - MÉTIER : le mot en italique blanc, écrit EXACTEMENT comme dans le H1 ;
 *  - SECTEUR : les trois couleurs du visuel (le champ le plus structurant) ;
 *  - MOT-CLÉ : le nom du fichier, l'alt et la légende (rien dans l'image) ;
 *  - OUTILS : facultatif, pour imposer un objet ;
 *  - POINTS CLÉS : l'alt et la légende, parfois le choix de l'illustration.
 */

export const SECTEURS = [
  "Électricité & réseaux",
  "Gros œuvre & maçonnerie",
  "Menuiserie, agencement & fermetures",
  "Plomberie, chauffage & génie climatique",
  "Couverture, étanchéité & façade",
  "Plâtrerie, peinture & finitions",
  "Charpente & structures",
  "Travaux publics & VRD",
  "Revêtements (sols & murs)",
] as const;
export type Secteur = (typeof SECTEURS)[number];

/** Fond / clair / moyen, la couleur dite dans l'alt, et les objets repères de la charte. */
export const SECTEUR_PALETTE: Record<Secteur, { fond: string; clair: string; moyen: string; nom: string; objets: string }> = {
  "Électricité & réseaux": { fond: "#D99A23", clair: "#F0D7A7", moyen: "#B8831E", nom: "jaune moutarde", objets: "Ampoule et tournevis" },
  "Gros œuvre & maçonnerie": { fond: "#D27258", clair: "#EDC7BC", moyen: "#B2614B", nom: "terre cuite", objets: "Mur de briques et truelle" },
  "Menuiserie, agencement & fermetures": { fond: "#C49A6C", clair: "#E7D7C4", moyen: "#A7835C", nom: "bois clair", objets: "Fenêtre et rabot" },
  "Plomberie, chauffage & génie climatique": { fond: "#5FA8D3", clair: "#BFDCED", moyen: "#518FB3", nom: "bleu", objets: "Tuyau coudé et clé à molette" },
  "Couverture, étanchéité & façade": { fond: "#7F8DB5", clair: "#CCD1E1", moyen: "#6C789A", nom: "bleu ardoise", objets: "Pan de toit en tuiles et échelle" },
  "Plâtrerie, peinture & finitions": { fond: "#D88BB0", clair: "#EFD1DF", moyen: "#B87696", nom: "rose", objets: "Rouleau et pot de peinture" },
  "Charpente & structures": { fond: "#7FA052", clair: "#CCD9BA", moyen: "#6C8846", nom: "vert", objets: "Ferme de charpente et marteau" },
  "Travaux publics & VRD": { fond: "#F0903A", clair: "#F9D3B0", moyen: "#CC7A31", nom: "orange", objets: "Cône de chantier et canalisation" },
  "Revêtements (sols & murs)": { fond: "#4FB3A9", clair: "#B9E1DD", moyen: "#439890", nom: "turquoise", objets: "Carreaux et spatule crantée" },
};

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/g, "oe").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Le secteur d'une fiche d'après sa catégorie WordPress (`informations_cles.categorie`, texte
 * libre). « Bois & gros œuvre » → Charpente & structures (règle de la charte). Null si la
 * catégorie ne correspond à aucun des 9 secteurs. Pur (testé).
 */
export function secteurOf(categorie: unknown): Secteur | null {
  const c = fold(String(categorie ?? ""));
  if (!c) return null;
  if (c === fold("Bois & gros œuvre")) return "Charpente & structures";
  const exact = SECTEURS.find((s) => fold(s) === c);
  if (exact) return exact;
  // Une variante d'écriture (« Électricité et réseaux ») : le premier mot porteur suffit.
  const head = c.split(" ")[0];
  return SECTEURS.find((s) => fold(s).split(" ")[0] === head) ?? null;
}

/** Le H1 de la fiche sur la vitrine : `informations_cles.titre`, sinon le titre WordPress. Pur. */
export function jobH1(acf: unknown, title: unknown): string {
  const ic = acf && typeof acf === "object" ? ((acf as Record<string, unknown>).informations_cles as Record<string, unknown> | undefined) : undefined;
  return String(ic?.titre || title || "").replace(/\s+/g, " ").trim();
}

/**
 * La forme masculine du métier, spécialité comprise, sans « (H/F) » : « Maçon / Maçonne » →
 * « Maçon » ; « Monteur / Monteuse de réseaux électriques » → « Monteur de réseaux électriques »
 * (autant de mots retirés à droite qu'il y en a à gauche du « / »). Pur (testé).
 */
export function jobShort(h1: string): string {
  const clean = h1.replace(/\(\s*H\s*\/\s*F\s*\)/gi, " ").replace(/\s+/g, " ").trim();
  const [left, ...rest] = clean.split(/\s+\/\s+/);
  if (!rest.length) return clean;
  const n = left.trim().split(" ").length;
  const tail = rest.join(" / ").trim().split(" ").slice(n).join(" ");
  return `${left.trim()}${tail ? ` ${tail}` : ""}`;
}

/** Le mot-clé principal du visuel : « fiche métier maçon » (nom de fichier, alt, légende). Pur (testé). */
export function jobImageKeyword(h1: string): string {
  const m = jobShort(h1);
  return m ? `fiche métier ${m.toLowerCase()}` : "";
}

/** Les points clés de la fiche (`points_cles`), 3 au plus, en texte. Pur. */
export function jobKeyPoints(acf: unknown): string[] {
  const list = acf && typeof acf === "object" ? (acf as Record<string, unknown>).points_cles : null;
  if (!Array.isArray(list)) return [];
  return list
    .map((p) => String((p && typeof p === "object" ? (p as Record<string, unknown>).valeur : p) ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 3);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Texte alternatif pré-rempli : les objets repères du secteur, la couleur, le mot-clé. 125 caractères au plus. Pur (testé). */
export function jobAltText(secteur: Secteur | null, h1: string): string {
  const k = jobImageKeyword(h1);
  const p = secteur ? SECTEUR_PALETTE[secteur] : null;
  const full = p ? `${p.objets} en grand format sur fond ${p.nom}, ${k} : missions, salaire et formation` : `Outils emblématiques du métier en grand format, ${k} : missions, salaire et formation`;
  if (full.length <= 125) return full;
  const short = p ? `${p.objets} sur fond ${p.nom}, ${k}` : `Outils du métier, ${k}`;
  return short.length <= 125 ? short : short.slice(0, 124).replace(/\s+\S*$/, "");
}

/** Légende courte (une phrase). Pur (testé). */
export const jobCaption = (h1: string) => `${cap(jobShort(h1) || h1)} : missions, salaire, formation et débouchés, par TIM Management.`;

/**
 * LE PROMPT DU VISUEL POUR CLAUDE DESIGN — texte de la direction du 20/11/2026, mot pour mot ;
 * seul le bloc « À REMPLIR » change. Pur (testé).
 */
export function buildJobImagePrompt(o: { h1: string; secteur: Secteur | null; categorie?: string | null; keyword: string; outils?: string | null; keyPoints?: string[] }): string {
  const pts = (o.keyPoints ?? []).length ? (o.keyPoints ?? []) : ["(aucun : appuie-toi sur le H1)"];
  const secteur = o.secteur ?? `à choisir parmi les 9 secteurs ci-dessous (catégorie de la fiche : « ${o.categorie || "aucune"} »)`;
  return `Crée le visuel de fiche métier Tim Management selon la charte validée « Fiches métiers — C Plein cadre » (référence : https://claude.ai/artifact/G3wMGBvE4buLGoqzsadnkH). Seuls le titre, la couleur de secteur et l'illustration changent ; tout le reste est figé. L'image est publiée uniquement sur le site vitrine tim-management.co.

=== À REMPLIR ===
H1 de la fiche : ${o.h1}
Métier (tel qu'il est écrit dans le H1, mis en italique blanc) : ${o.h1}
Secteur : ${secteur}  (un des 9 secteurs de la palette ci-dessous ; « Bois & gros œuvre » → Charpente & structures)
Mot-clé principal SEO : ${o.keyword || "déduis-le du H1"}
Outils / objets emblématiques (facultatif, sinon choisis) : ${o.outils?.trim() || ""}
Points clés de la fiche (pour l'illustration, l'alt et la légende) :
${pts.map((p) => `- ${p}`).join("\n")}

=== CHARTE FIGÉE ===
Format : 1920×1080 px. Fond plein de la couleur « fond » du secteur, sur toute la surface (pas de panneau).
Titre : DM Sans Bold, #111111, x=120, largeur 1020 px, centré verticalement, interligne 1.02, approche −0.03em. Taille selon la longueur du H1 : ≤48 caractères = 112 px, ≤72 = 96 px, >72 = 84 px. Espace insécable avant « : ; ? ! ».
Métier : le nom du métier tel qu'il figure dans le H1, en Instrument Serif italique 400, taille 1.1em, couleur #FFFFFF, insécable (ne se coupe pas sur deux lignes). S'il est trop long pour tenir sur une ligne, n'en mettre en italique que le mot principal.
Logo : symbole Tim blanc #FFFFFF seul (sans texte), 76 px, à 96 px du bord droit et 84 px du bas.
Aucune étiquette, aucun nom « Tim Management », aucun autre texte.
Illustration : 1 ou 2 objets emblématiques du métier en très grand format, zone x≈1100–1860, y≈220–980 ; elle peut sortir du cadre vers le bas ou la droite. Elle ne passe jamais sous la zone du titre (x<1140) ni sous le logo (garder libre x 1700–1920 × y 880–1080). Pas de personnage. Formes plates simples, contour noir 5 px #111111, remplissages blanc / « clair » / « moyen » du secteur uniquement.

Palette par secteur (fond / clair / moyen) :
- Électricité & réseaux : #D99A23 / #F0D7A7 / #B8831E
- Gros œuvre & maçonnerie : #D27258 / #EDC7BC / #B2614B
- Menuiserie, agencement & fermetures : #C49A6C / #E7D7C4 / #A7835C
- Plomberie, chauffage & génie climatique : #5FA8D3 / #BFDCED / #518FB3
- Couverture, étanchéité & façade : #7F8DB5 / #CCD1E1 / #6C789A
- Plâtrerie, peinture & finitions : #D88BB0 / #EFD1DF / #B87696
- Charpente & structures (et Bois & gros œuvre) : #7FA052 / #CCD9BA / #6C8846
- Travaux publics & VRD : #F0903A / #F9D3B0 / #CC7A31
- Revêtements (sols & murs) : #4FB3A9 / #B9E1DD / #439890

Choix de l'illustration : si le champ « Outils / objets emblématiques » est vide, prends les objets les plus reconnaissables du métier en silhouette. Repères : électricien → ampoule, prise ou tableau électrique + tournevis ; maçon → mur de briques + truelle ; menuisier → fenêtre ou porte + rabot ; plombier / chauffagiste → tuyau coudé + clé à molette ; couvreur → pan de toit en tuiles + échelle ; peintre / plaquiste → rouleau + pot de peinture ; charpentier → ferme de charpente + marteau ; travaux publics → cône de chantier + canalisation ou pelle ; carreleur → carreaux + spatule crantée. Si aucun objet ne colle vraiment au métier, propose une nouvelle illustration dans le même style et dis-le-moi.

=== LIVRABLES SEO / GEO ===
1. Un seul fichier : WebP 1920×1080, qualité ~82, moins de 200 Ko. Nom = slug du mot-clé principal (minuscules, sans accents, mots séparés par des tirets, 60 caractères max, sans mots vides inutiles). Ex. : fiche-metier-macon-salaire-formation.webp
2. Métadonnées : toutes supprimées (EXIF, XMP, GPS, logiciel), sauf le copyright « Tim Management ».
3. Texte alt (125 caractères max) : décrit ce que montre l'image et reprend le mot-clé principal naturellement. Pas de « image de », pas de copie mot pour mot du H1.
4. Légende courte (1 phrase) utilisable sous l'image.
5. Pas de bloc JSON-LD : Yoast le génère à partir de l'image principale (et le site ne sert pas les images sur tim-management.co/…, elles restent sur cms.tim-management.co).
6. Aucune mention d'IA ou d'outil de génération nulle part : ni dans l'image, ni dans le nom de fichier, ni dans les métadonnées, ni dans l'alt ou la légende.
7. Rappel : le H1 doit rester en texte HTML sur la page, car le texte dans l'image n'est pas lu par Google ni par les IA.

Avant d'exporter, vérifie que le titre tient sur 4 lignes maximum sans déborder sur l'illustration, et que rien ne touche le logo. Envoie-moi le fichier WebP, puis le nom de fichier, l'alt et la légende prêts à coller.`;
}
