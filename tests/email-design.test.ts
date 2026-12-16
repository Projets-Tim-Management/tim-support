import { describe, expect, it } from "vitest";

import { DESIGN_PRESETS } from "@/modules/marketing/lib/email-design/presets";
import { renderBlock, renderDesign } from "@/modules/marketing/lib/email-design/render";
import { inline } from "@/modules/marketing/lib/email-inline";
import { personalize } from "@/modules/marketing/lib/mass-email";
import { BLOCK_CATALOG, DEFAULT_THEME, newBlock, normalizeDesign, type Block } from "@/modules/marketing/lib/email-design/types";

const ctx = { theme: DEFAULT_THEME, firstName: "Karim" };

describe("designs d'e-mail : le moteur de rendu", () => {
  it("chaque bloc du catalogue se rend sans erreur dans l'éditeur", () => {
    for (const { type } of BLOCK_CATALOG) expect(renderBlock(newBlock(type), { ...ctx, editor: true }).length).toBeGreaterThan(20);
  });

  it("l'e-mail envoyé ne garde rien de ce qui reste à remplir (02/12/2026)", () => {
    // Image sans adresse, photo d'en-tête absente : l'aide n'est montrée que dans l'éditeur.
    expect(renderBlock(newBlock("image"), { ...ctx, editor: true })).toContain("Ajoutez une image");
    expect(renderBlock(newBlock("image"), ctx)).toBe("");
    const header = { ...newBlock("header"), right: "photo", photoUrl: "" } as Block;
    expect(renderBlock(header, { ...ctx, editor: true })).toContain(">photo<");
    expect(renderBlock(header, ctx)).not.toContain(">photo<");
    // Un bouton sans lien valide ne part pas : jamais de href="#" chez le destinataire.
    expect(renderBlock(newBlock("button"), ctx)).toBe("");
    expect(renderBlock({ ...newBlock("button"), url: "https://x.fr" } as Block, ctx)).toContain('href="https://x.fr"');
    const cta = renderBlock({ ...newBlock("cta"), buttonUrl: "" } as Block, ctx);
    expect(cta).not.toContain('href="#"');
    // Listes vidées : pas de bandeau vide.
    expect(renderBlock({ ...newBlock("tiles"), tiles: [] } as Block, ctx)).toBe("");
    expect(renderBlock({ ...newBlock("steps"), steps: [" "] } as Block, ctx)).toBe("");
    expect(renderBlock({ ...newBlock("cards"), cards: [] } as Block, ctx)).toBe("");
  });

  it("un libellé de bouton ne crée pas de lien dans le lien, et une url garde ses parenthèses", () => {
    const html = renderBlock({ ...newBlock("button"), label: "[Voir](https://y.fr)", url: "https://x.fr" } as Block, ctx);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(inline("[Page](https://fr.wikipedia.org/wiki/A_(b))", { linkColor: "#f00" })).toContain('href="https://fr.wikipedia.org/wiki/A_(b)"');
    expect(inline('[x](https://a.fr/?q="z")', { linkColor: "#f00" })).not.toContain("href");
  });

  it("échappe le texte saisi, met en gras, fait des liens sûrs et personnalise", () => {
    const html = inline(personalize('Bonjour {{prenom}}, **voici** [le lien](https://x.fr/a?b=1&c=2) <script>alert(1)</script>', "Karim"), { linkColor: "#f00" });
    expect(html).toContain("Bonjour Karim,");
    expect(html).toContain("<strong>voici</strong>");
    expect(html).toContain('href="https://x.fr/a?b=1&amp;c=2"');
    expect(html).not.toContain("<script>");
    const trap = inline("[piège](javascript:alert(1))", { linkColor: "#f00" });
    expect(trap).not.toContain("href");
    expect(trap.startsWith("piège")).toBe(true);
    expect(inline(personalize("Bonjour {{prenom}},", null), { linkColor: "#f00" })).toBe("Bonjour,");
  });

  it("ne met jamais une adresse dangereuse dans un bouton ni une image", () => {
    const button = { ...newBlock("button"), url: "javascript:alert(1)" } as Block;
    expect(renderBlock(button, ctx)).not.toContain("javascript:");
    const image = { ...newBlock("image"), url: 'https://x.fr/a.png" onerror="x' } as Block;
    expect(renderBlock(image, ctx)).not.toContain('onerror="x');
  });

  it("l'e-mail entier porte l'objet personnalisé, la désinscription et une version texte", () => {
    const preset = DESIGN_PRESETS.find((p) => p.key === "messages")!;
    const mail = renderDesign(preset.design(), { subject: "Pour {{prenom}}", preheader: "Aperçu", firstName: "Karim", recipientEmail: "k@x.fr", unsubscribeUrl: "https://s.fr/desinscription?t=1" });
    expect(mail.subject).toBe("Pour Karim");
    expect(mail.html).toContain("Se désabonner");
    expect(mail.html).toContain("https://s.fr/desinscription?t=1");
    expect(mail.html).toContain("Le chantier a enfin<br>sa messagerie.");
    expect(mail.text).toContain("Se désabonner : https://s.fr/desinscription?t=1");
    expect(mail.text).toContain("1. Mettez l'application à jour");
  });

  it("relit un design incomplet : couleurs invalides remplacées, blocs inconnus écartés, réglages complétés", () => {
    const d = normalizeDesign({ theme: { accent: "rouge", dark: "#111111" }, blocks: [{ type: "inconnu" }, { type: "text", text: "Salut" }] });
    expect(d.theme).toEqual({ accent: DEFAULT_THEME.accent, dark: "#111111", background: DEFAULT_THEME.background, logoUrl: "", radii: DEFAULT_THEME.radii });
    expect(d.blocks).toHaveLength(1);
    expect(d.blocks[0]).toMatchObject({ type: "text", text: "Salut", align: "left", size: "normal" });
    expect(d.blocks[0].id).toBeTruthy();
    expect(normalizeDesign(null).blocks).toEqual([]);
  });
});

describe("l'en-tête enrichi (03/12/2026)", () => {
  const header = (o: Record<string, unknown>) => ({ ...newBlock("header"), ...o }) as Block;

  it("affiche son logo, une photo ronde à droite, ou un bouton", () => {
    expect(renderBlock(header({ logo: "custom", logoUrl: "https://x.fr/logo.png" }), ctx)).toContain('src="https://x.fr/logo.png"');
    const photo = renderBlock(header({ right: "photo", photoUrl: "https://x.fr/moi.jpg", photoShape: "round", photoSize: "large" }), ctx);
    expect(photo).toContain('src="https://x.fr/moi.jpg"');
    expect(photo).toContain("border-radius:50%");
    expect(photo).toContain('height="80"');
    expect(renderBlock(header({ right: "button", buttonLabel: "Se connecter", buttonUrl: "https://app.x.fr" }), ctx)).toContain('href="https://app.x.fr"');
    expect(renderBlock(header({ logo: "none", right: "none" }), ctx)).not.toContain("<img");
  });

  it("« De marque » prend le logo propre à l'en-tête, sinon celui du style", () => {
    const withTheme = { theme: { ...DEFAULT_THEME, logoUrl: "https://x.fr/marque.png" }, firstName: null };
    expect(renderBlock(header({ logo: "custom", logoUrl: "" }), withTheme)).toContain('src="https://x.fr/marque.png"');
    expect(renderBlock(header({ logo: "custom", logoUrl: "https://x.fr/autre.png" }), withTheme)).toContain('src="https://x.fr/autre.png"');
  });

  it("met l'image de l'accroche à droite du titre si on le demande", () => {
    const hero = { ...newBlock("hero"), imageUrl: "https://x.fr/a.png", imagePosition: "right" } as Block;
    expect(renderBlock(hero, ctx)).toContain('width="42%" valign="middle"');
  });
});

describe("« Générer avec Claude » : le format commun devient de vrais blocs", async () => {
  const { toBlock } = await import("@/modules/marketing/lib/email-design/generate-server");
  const g = (o: Record<string, unknown>) => ({ type: "text", pill: "", title: "", text: "", buttonLabel: "", buttonUrl: "", tint: "", items: [], ...o }) as Parameters<typeof toBlock>[0];
  const item = (o: Record<string, unknown>) => ({ icon: "", title: "", text: "", url: "", color: "", mine: false, ...o });

  it("range chaque champ à sa place, avec les réglages par défaut", () => {
    expect(toBlock(g({ type: "hero", pill: "✨ Nouveau", title: "Titre", tint: "#f5f7ff", buttonLabel: "Voir", buttonUrl: "https://x.fr" }))).toMatchObject({ type: "hero", pill: "✨ Nouveau", tint: "#f5f7ff", imagePosition: "below", align: "left" });
    expect(toBlock(g({ type: "heading", pill: "Pourquoi", title: "T" }))).toMatchObject({ eyebrow: "Pourquoi", title: "T" });
    expect(toBlock(g({ type: "header", text: "Nouveauté" }))).toMatchObject({ logo: "tim", note: "Nouveauté" });
  });

  it("remplace une couleur hors palette, et découpe les points d'une carte", () => {
    const tiles = toBlock(g({ type: "tiles", items: [item({ title: "A", color: "violet fluo" }), item({ title: "B", color: "#e3f4ea" })] }));
    expect(tiles).toMatchObject({ tiles: [{ title: "A", color: "#e2e9ff" }, { title: "B", color: "#e3f4ea" }] });
    const cards = toBlock(g({ type: "cards", items: [item({ icon: "📱", title: "Mobile", text: "- Un\n- Deux", url: "https://x.fr", color: "#1838b0" })] }));
    expect(cards).toMatchObject({ cards: [{ tag: "📱 Mobile", color: "#1838b0", items: [{ text: "Un" }, { text: "Deux" }], linkLabel: "En savoir plus" }] });
  });

  it("fait une conversation et des étapes", () => {
    expect(toBlock(g({ type: "chat", title: "Chantier", text: "4 membres", items: [item({ title: "Karim · Chef", text: "Bonjour" }), item({ text: "Merci", mine: true, url: "plan.pdf" })] }))).toMatchObject({
      messages: [{ who: "Karim · Chef", mine: false }, { who: "", mine: true, file: "plan.pdf" }],
    });
    expect(toBlock(g({ type: "steps", items: [item({ title: "Un" }), item({ title: "Deux" })] }))).toMatchObject({ steps: ["Un", "Deux"] });
  });
});

describe("les arrondis, par type d'élément (03/12/2026)", () => {
  const theme = (radii: Record<string, string>) => ({ ...ctx, theme: { ...DEFAULT_THEME, radii: { ...DEFAULT_THEME.radii, ...radii } } }) as typeof ctx;

  it("par défaut, la charte V2 (16/12/2026) : panneaux et tuiles à 20, étiquettes à 8, jamais de pilule", () => {
    expect(renderBlock(newBlock("hero"), ctx)).toContain("border-radius:20px");
    expect(renderBlock(newBlock("hero"), ctx)).toContain("border-radius:8px");
    expect(renderBlock(newBlock("hero"), ctx)).not.toContain("border-radius:999px");
    expect(renderBlock(newBlock("tiles"), ctx)).toContain("border-radius:20px");
  });

  it("chaque type d'élément suit SON réglage, partout dans l'e-mail", () => {
    const t = theme({ panel: "none", pill: "small", button: "large", tile: "large", image: "small" });
    const hero = renderBlock(newBlock("hero"), t);
    expect(hero).toContain("border-radius:0px;background:#e2e9ff");
    expect(hero).toContain("border-radius:4px;background:#ffffff");
    expect(hero).not.toContain("border-radius:999px;background:#ffffff");
    expect(renderBlock({ ...newBlock("button"), url: "https://x.fr" } as Block, t)).toContain("border-radius:16px");
    expect(renderBlock(newBlock("tiles"), t)).toContain("border-radius:24px");
    expect(renderBlock({ ...newBlock("image"), url: "https://x.fr/a.png" } as Block, t)).toContain("border-radius:8px");
  });

});

describe("la pastille de la conversation et les numéros des étapes (03/12/2026)", () => {
  it("la pastille d'état se masque et se personnalise", () => {
    expect(renderBlock(newBlock("chat"), ctx)).toContain("● En ligne");
    expect(renderBlock({ ...newBlock("chat"), status: "" } as Block, ctx)).not.toContain("En ligne");
    const custom = renderBlock({ ...newBlock("chat"), status: "3 nouveaux", statusColor: "#4b57d6", statusTint: "#eef1ff" } as Block, ctx);
    expect(custom).toContain("3 nouveaux");
    expect(custom).toContain("background:#eef1ff");
    expect(custom).toContain("color:#4b57d6");
  });

  it("les numéros des étapes : texte « 01 » par défaut, pastille ou cercle, format et taille", () => {
    expect(renderBlock(newBlock("steps"), ctx)).toContain(">01<");
    const filled = renderBlock({ ...newBlock("steps"), numberStyle: "filled", numberFormat: "plain", numberSize: "large" } as Block, ctx);
    expect(filled).toContain(">1<");
    expect(filled).toContain("font-size:26px");
    expect(filled).toContain("background:#e0303d");
    expect(renderBlock({ ...newBlock("steps"), numberStyle: "ring" } as Block, ctx)).toContain("border:2px solid #e0303d");
    expect(renderBlock({ ...newBlock("steps"), dividers: false } as Block, ctx)).not.toContain("border-left:1px");
  });

  it("un ancien bloc sans ces réglages les reçoit par défaut", () => {
    const d = normalizeDesign({ blocks: [{ type: "steps", steps: ["A"] }, { type: "chat", title: "T" }] });
    expect(d.blocks[0]).toMatchObject({ numberStyle: "text", numberFormat: "padded", dividers: true });
    expect(d.blocks[1]).toMatchObject({ status: "● En ligne" });
  });
});

describe("la conversation « en train d'écrire » (03/12/2026)", () => {
  it("n'affiche les trois points que si on le demande, avec ou sans nom", () => {
    expect(renderBlock(newBlock("chat"), ctx)).not.toContain("•••");
    const on = renderBlock({ ...newBlock("chat"), typing: true, typingWho: "Sophie · Conductrice" } as Block, ctx);
    expect(on).toContain("•••");
    expect(on).toContain("Sophie · Conductrice");
    expect(renderBlock({ ...newBlock("chat"), typing: true, typingWho: "" } as Block, ctx)).toContain("•••");
  });
});

describe("la couleur des numéros d'étapes (03/12/2026)", () => {
  it("en rouge étincelle par défaut (charte V2 : le rouge ponctue), ou la couleur choisie", () => {
    expect(renderBlock({ ...newBlock("steps"), numberStyle: "filled" } as Block, ctx)).toContain("background:#e0303d");
    const indigo = renderBlock({ ...newBlock("steps"), numberStyle: "filled", numberColor: "#4b57d6" } as Block, ctx);
    expect(indigo).toContain("background:#4b57d6");
    expect(indigo).not.toContain("background:#e0303d");
    // Une couleur invalide est écartée à la relecture du design : le moteur ne la reçoit jamais.
    const [relu] = normalizeDesign({ blocks: [{ type: "steps", numberColor: "rouge" }] }).blocks;
    expect(renderBlock(relu, ctx)).toContain("color:#e0303d");
  });
});

describe("l'e-mail sur téléphone (03/12/2026)", () => {
  it("porte les règles qui empilent les colonnes, et les tuiles / cartes / bandeau final les utilisent", () => {
    const preset = DESIGN_PRESETS.find((p) => p.key === "messages")!;
    const html = renderDesign(preset.design(), { subject: "x", firstName: null }).html;
    expect(html).toContain("@media only screen and (max-width: 480px)");
    expect(html.match(/class="m-col"/g)!.length).toBe(5);
    expect(html).toContain('class="m-block m-hero"');
    // Les cellules des panneaux gardent leurs marges intérieures sur téléphone.
    expect(html).toContain(".m-hero { padding: 26px 22px 24px !important; }");
  });
});

describe("la relecture d'un design est sûre (revue du 03/12/2026)", () => {
  it("écarte une couleur trafiquée, un choix inconnu, un mauvais type et un champ inconnu", () => {
    const [tiles, text, chat] = normalizeDesign({
      blocks: [
        { type: "tiles", tiles: [{ title: "A", color: "red;background:url(javascript:alert(1))" }, "pas un objet"] },
        { type: "text", text: 42, align: "justify", size: "énorme", pirate: "<script>" },
        { type: "chat", statusTint: '"><img src=x onerror=alert(1)>', messages: [{ text: "Salut", mine: "oui" }] },
      ],
    }).blocks;
    expect(tiles).toMatchObject({ tiles: [{ title: "A", color: "#f5f7ff" }, { title: "", color: "#f5f7ff" }] });
    expect(text).toMatchObject({ align: "left", size: "normal" });
    expect((text as { text: string }).text).toContain("Votre texte");
    expect(text).not.toHaveProperty("pirate");
    expect(chat).toMatchObject({ statusTint: "#e3f4ea", messages: [{ text: "Salut", mine: false, who: "", file: "" }] });
    // Le rendu ne contient plus rien de ce qui a été injecté.
    const html = [tiles, text, chat].map((b) => renderBlock(b, ctx)).join("");
    expect(html).not.toMatch(/javascript:|onerror|<script/);
  });

  it("garde un identifiant propre, en remplace un douteux, et borne la longueur des listes et des textes", () => {
    const [a, b] = normalizeDesign({ blocks: [{ type: "divider", id: "b123-ok" }, { type: "steps", id: "<x>", steps: Array.from({ length: 30 }, () => "x".repeat(9000)) }] }).blocks;
    expect(a.id).toBe("b123-ok");
    expect(b.id).not.toBe("<x>");
    expect((b as { steps: string[] }).steps).toHaveLength(12);
    expect((b as { steps: string[] }).steps[0]).toHaveLength(4000);
  });

  it("écarte un arrondi hors des niveaux de son élément (plus de pilule depuis la charte V2)", () => {
    const d = normalizeDesign({ theme: { radii: { button: "full", image: "full", tile: "large" } } });
    expect(d.theme.radii).toMatchObject({ button: "medium", image: "medium", tile: "large" });
  });

  it("un design conforme garde exactement le même rendu, et relire deux fois ne change plus rien", () => {
    const preset = DESIGN_PRESETS.find((p) => p.key === "messages")!.design();
    const once = normalizeDesign(JSON.parse(JSON.stringify(preset)));
    const opts = { subject: "x", firstName: "Karim" };
    expect(renderDesign(once, opts).html).toBe(renderDesign(preset, opts).html);
    expect(normalizeDesign(once)).toEqual(once);
  });
});

describe("les règles téléphone, une seule source (revue du 03/12/2026)", async () => {
  const { mobileRules, FOOTER_ADDRESS } = await import("@/modules/marketing/lib/email-design/render");
  it("préfixe chaque règle pour le canevas, et les garde nues pour l'e-mail", () => {
    const prefixed = mobileRules(".ed-phone-canvas").split("\n");
    expect(prefixed.every((r) => r.startsWith(".ed-phone-canvas ."))).toBe(true);
    expect(mobileRules().split("\n")).toHaveLength(prefixed.length);
  });
  it("le pied de l'e-mail reprend l'adresse de la société du support", () => {
    const html = renderDesign({ theme: DEFAULT_THEME, blocks: [newBlock("text")] }, { subject: "x", firstName: null }).html;
    expect(FOOTER_ADDRESS).toMatch(/^TIM Management · /);
    expect(html).toContain(FOOTER_ADDRESS.replace("·", "·"));
  });
});
