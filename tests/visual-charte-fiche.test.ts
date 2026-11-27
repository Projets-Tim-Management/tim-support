import { describe, expect, it } from "vitest";

import { fileSlug } from "@/modules/editorial/lib/visual/charte";
import { buildJobImagePrompt, jobAltText, jobCaption, jobH1, jobImageKeyword, jobKeyPoints, jobShort, SECTEURS, secteurOf } from "@/modules/editorial/lib/visual/charte-fiche";
import { altCaptionError, cleanFileName } from "@/modules/editorial/lib/visual/webp";

describe("charte des fiches métier : secteur", () => {
  it("reconnaît les 9 secteurs, même écrits autrement", () => {
    for (const s of SECTEURS) expect(secteurOf(s)).toBe(s);
    expect(secteurOf("Electricite et reseaux")).toBe("Électricité & réseaux");
    expect(secteurOf("  Gros œuvre & maçonnerie ")).toBe("Gros œuvre & maçonnerie");
  });
  it("« Bois & gros œuvre » va en Charpente & structures", () => {
    expect(secteurOf("Bois & gros œuvre")).toBe("Charpente & structures");
  });
  it("catégorie inconnue ou vide → null", () => {
    expect(secteurOf("Autres métiers")).toBeNull();
    expect(secteurOf("")).toBeNull();
    expect(secteurOf(null)).toBeNull();
  });
});

describe("charte des fiches métier : textes", () => {
  const acf = { informations_cles: { titre: "Maçon / Maçonne", categorie: "Gros œuvre & maçonnerie" }, points_cles: [{ valeur: "Salaire médian de 2400 €." }, { valeur: "<b>Tension</b> très élevée." }, { valeur: "Accessible dès le CAP." }, { valeur: "En trop." }] };
  it("H1 = titre des informations clés, sinon le titre", () => {
    expect(jobH1(acf, "autre")).toBe("Maçon / Maçonne");
    expect(jobH1({}, "Plaquiste")).toBe("Plaquiste");
  });
  it("forme courte, mot-clé, nom de fichier", () => {
    expect(jobShort("Maçon / Maçonne")).toBe("Maçon");
    expect(jobShort("Monteur / Monteuse de réseaux électriques")).toBe("Monteur de réseaux électriques");
    expect(jobShort("Installateur mainteneur / Installatrice mainteneuse en systèmes solaires")).toBe("Installateur mainteneur en systèmes solaires");
    expect(jobShort("Staffeur Stuqueur / Staffeuse Stuqueuse")).toBe("Staffeur Stuqueur");
    expect(jobShort("Peintre en bâtiment (H/F)")).toBe("Peintre en bâtiment");
    expect(fileSlug(jobImageKeyword("Manœuvre bâtiment (H/F)"), "")).toBe("fiche-metier-manoeuvre-batiment");
    expect(fileSlug(jobImageKeyword("Monteur / Monteuse de réseaux électriques"), "")).toBe("fiche-metier-monteur-reseaux-electriques");
    expect(jobImageKeyword("Maçon / Maçonne")).toBe("fiche métier maçon");
    expect(fileSlug(jobImageKeyword("Maçon / Maçonne"), "")).toBe("fiche-metier-macon");
  });
  it("3 points clés au plus, en texte", () => {
    expect(jobKeyPoints(acf)).toEqual(["Salaire médian de 2400 €.", "Tension très élevée.", "Accessible dès le CAP."]);
    expect(jobKeyPoints({})).toEqual([]);
  });
  it("alt de 125 caractères au plus, avec le mot-clé, sans mention d'IA", () => {
    const long = "Installateur mainteneur / Installatrice mainteneuse en systèmes solaires, thermiques et photovoltaïques";
    for (const [s, h] of [["Gros œuvre & maçonnerie", "Maçon / Maçonne"], ["Plomberie, chauffage & génie climatique", long], [null, "Ramoneur / Ramoneuse"]] as const) {
      const alt = jobAltText(s, h);
      expect(alt.length).toBeLessThanOrEqual(125);
      expect(altCaptionError(alt, jobCaption(h))).toBeNull();
    }
    expect(jobAltText("Gros œuvre & maçonnerie", "Maçon / Maçonne")).toContain("fiche métier maçon");
    expect(jobCaption("Maçon / Maçonne")).toBe("Maçon : missions, salaire, formation et débouchés, par TIM Management.");
  });
});

describe("prompt du visuel des fiches", () => {
  it("remplit le bloc « À REMPLIR » et garde la charte mot pour mot", () => {
    const p = buildJobImagePrompt({ h1: "Maçon / Maçonne", secteur: "Gros œuvre & maçonnerie", keyword: "fiche métier maçon", keyPoints: ["A", "B"] });
    expect(p).toContain("H1 de la fiche : Maçon / Maçonne\n");
    expect(p).toContain("Métier (tel qu'il est écrit dans le H1, mis en italique blanc) : Maçon / Maçonne\n");
    expect(p).toContain("Secteur : Gros œuvre & maçonnerie  (un des 9 secteurs");
    expect(p).toContain("Mot-clé principal SEO : fiche métier maçon\n");
    expect(p).toContain("- A\n- B\n");
    expect(p).toContain("« Fiches métiers — C Plein cadre »");
    expect(p).toContain("- Revêtements (sols & murs) : #4FB3A9 / #B9E1DD / #439890");
    expect(p).not.toContain("{{");
  });
  it("secteur inconnu : demande de choisir, en donnant la catégorie", () => {
    const p = buildJobImagePrompt({ h1: "Ramoneur", secteur: null, categorie: "Autres", keyword: "fiche métier ramoneur" });
    expect(p).toContain("Secteur : à choisir parmi les 9 secteurs ci-dessous (catégorie de la fiche : « Autres »)");
    expect(p).toContain("- (aucun : appuie-toi sur le H1)");
  });
});

describe("images : contrôles communs", () => {
  it("alt obligatoire, 125 caractères, aucune mention d'IA", () => {
    expect(altCaptionError("")).toMatch(/obligatoire/);
    expect(altCaptionError("x".repeat(126))).toMatch(/trop long/);
    expect(altCaptionError("Un mur", "Généré par IA")).toMatch(/IA/);
    expect(altCaptionError("Un mur de briques")).toBeNull();
  });
  it("nom de fichier : celui de Claude Design s'il est propre", () => {
    expect(cleanFileName("fiche-metier-macon.webp", "x")).toBe("fiche-metier-macon.webp");
    expect(cleanFileName("Mon Image (2).png", "fiche-metier-macon")).toBe("fiche-metier-macon.webp");
  });
});
