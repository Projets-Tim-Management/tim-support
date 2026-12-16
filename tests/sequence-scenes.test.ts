import { describe, expect, it } from "vitest";

import { buildSequenceEmail } from "@/modules/marketing/lib/sequence-emails";
import { nextMessageTitle, renderScene } from "@/modules/marketing/lib/sequence-scenes";
import { SCENE_OPTIONS } from "@/modules/marketing/lib/sequences";
import { nextMessages, RELANCES_SCENES } from "../scripts/relances-scenes";

const ctx = { firstName: "Julie", email: "julie@exemple.fr", unsubscribeUrl: "https://x.fr/desinscription?t=1" };
const theme = (o: Record<string, unknown> = {}) => ({
  key: "k",
  style: "scene",
  scene: "planning",
  title: "Quand le planning saute",
  subject: "Objet",
  paragraphs: [{ text: "Premier paragraphe" }],
  payoff: "La phrase qui reste",
  cta: "Voir le planning",
  url: "https://tim-management.co/plannings-ouvriers",
  ...o,
});

describe("relances au style « Scène » (16/12/2026)", () => {
  it("chaque thème a sa propre mise en scène, avec les textes du message", () => {
    const seen = new Set<string>();
    for (const { value } of SCENE_OPTIONS) {
      const html = renderScene(value, { title: `Titre ${value}`, paragraphs: ["Un", "Deux"], payoff: "Reste", cta: "Bouton", url: "https://x.fr/a" })!;
      expect(html).toContain(`Titre ${value}`);
      expect(html).toContain('href="https://x.fr/a"');
      expect(html).toContain("Bouton");
      seen.add(html.replace(/Titre [a-z-]+/, ""));
    }
    // Neuf scènes, neuf dessins différents : c'est toute la demande.
    expect(seen.size).toBe(SCENE_OPTIONS.length);
  });

  it("échappe les textes venus de la base, et ne perd pas un paragraphe en trop", () => {
    const html = renderScene("engins", { title: "Pelle & <b>co</b>", paragraphs: ["Placé", "En trop <i>"], payoff: "Reste", cta: "Voir", url: "https://x.fr" })!;
    expect(html).toContain("Pelle &amp; &lt;b&gt;co&lt;/b&gt;");
    expect(html).toContain("En trop &lt;i&gt;");
    expect(html).not.toContain("<b>co</b>");
  });

  it("annonce le prochain e-mail, ou invite à répondre pour le dernier", () => {
    const last = buildSequenceEmail(theme(), ctx)!;
    expect(last.html).toContain("Une question ? Répondez simplement à cet e-mail.");
    const mid = buildSequenceEmail(theme(), { ...ctx, nextTitle: "Les heures qu'on retrouve le vendredi" })!;
    expect(mid.html).toContain("Prochain e-mail : les heures qu'on retrouve le vendredi.");
    expect(mid.text).toContain("Prochain e-mail : Les heures qu'on retrouve le vendredi");
    expect(mid.html).toContain("Se désabonner");
    // Pas de point après un titre-question.
    expect(buildSequenceEmail(theme(), { ...ctx, nextTitle: "Vos chantiers rentables, ce sont lesquels ?" })!.html).toContain("ce sont lesquels ?</p>");
  });

  it("un thème de scène inconnu retombe sur le style marketing ; sans bouton, rien ne part", () => {
    expect(buildSequenceEmail(theme({ scene: "inconnu" }), ctx)!.html).toContain("Besoin d'aide ?");
    expect(buildSequenceEmail(theme({ cta: "" }), ctx)).toBeNull();
    // Un nom hérité d'Object n'est pas une scène.
    expect(renderScene("constructor", { title: "T", paragraphs: [], payoff: "", cta: "B", url: "https://x.fr" })).toBeNull();
  });

  it("version texte : « Prochain e-mail » juste après le lien, avant la désinscription", () => {
    const { text } = buildSequenceEmail(theme(), { ...ctx, nextTitle: "Suite" })!;
    const lines = text.split("\n");
    const cta = lines.indexOf("Voir le planning : https://tim-management.co/plannings-ouvriers");
    expect(lines[cta + 2]).toBe("Prochain e-mail : Suite");
    expect(lines.findIndex((l) => l.startsWith("Se désabonner"))).toBeGreaterThan(cta + 2);
  });

  it("le prochain message suit l'ordre du prospect et saute ce qui est sauté", () => {
    const messages = [
      { key: "a", title: "A" },
      { key: "b", title: "B" },
      { key: "c", title: "C", active: false },
      { key: "d", title: "D" },
    ];
    expect(nextMessageTitle([{ key: "a" }, { key: "b" }], "a", messages)).toBe("B");
    expect(nextMessageTitle([{ key: "b" }, { key: "a" }], "a", messages)).toBeUndefined();
    expect(nextMessageTitle([{ key: "a" }, { key: "b", skipped: "x" }, { key: "c" }, { key: "d" }], "a", messages)).toBe("D");
  });
});

describe("script de bascule de la séquence « marketing »", () => {
  const current = [
    { id: "x1", key: "planning-ouvrier", delayValue: 2, delayUnit: "mois", besoin: "planning", subject: "S1", cta: "C1", url: "https://u1", image: { id: 321 } },
    { id: "x2", key: "pointage", delayValue: 3, delayUnit: "mois", besoin: "pointage", subject: "S2", cta: "C2", url: "https://u2", image: 322 },
    ...["feuilles-heures", "suivi-chantier", "planning-engins", "documents-rh", "analytique"].map((key) => ({ key, delayValue: 2, delayUnit: "mois", subject: key, cta: "c", url: "https://u", image: null })),
  ];

  it("met les neuf relances dans l'ordre validé, stock en 3 et messagerie en 4", () => {
    const next = nextMessages(current);
    expect(next.map((m) => m.key)).toEqual(["planning-ouvrier", "pointage", "stock", "messagerie", "feuilles-heures", "suivi-chantier", "planning-engins", "documents-rh", "analytique"]);
    expect(next.every((m) => m.style === "scene")).toBe(true);
    expect(RELANCES_SCENES).toHaveLength(9);
  });

  it("garde délais, besoins, objets, boutons et images ; les nouveautés partent à 2 mois avec leur page", () => {
    const next = nextMessages(current);
    expect(next[0]).toMatchObject({ delayValue: 2, besoin: "planning", subject: "S1", cta: "C1", url: "https://u1", image: 321 });
    expect(next[1]).toMatchObject({ delayValue: 3, image: 322 });
    expect(next[0]).not.toHaveProperty("id");
    expect(next[2]).toMatchObject({ key: "stock", delayValue: 2, delayUnit: "mois", url: "https://tim-management.co/gestion-stock", image: null });
    expect(next[3]).toMatchObject({ key: "messagerie", url: "https://tim-management.co/messagerie" });
  });
});
