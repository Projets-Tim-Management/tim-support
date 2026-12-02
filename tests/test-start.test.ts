import { describe, expect, it } from "vitest";

import { fillTemplate } from "@/modules/partner/lib/email-template";
import { mondayChoicesMarkdown, mondayLabel, mondaysFrom } from "@/modules/partner/lib/test-start";

describe("choisissez votre lundi", () => {
  it("propose quatre lundis à la suite", () => {
    expect(mondaysFrom("2026-12-28")).toEqual(["2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18"]);
    expect(mondaysFrom("n'importe quoi")).toEqual([]);
  });

  it("écrit le lundi en toutes lettres", () => {
    expect(mondayLabel("2026-12-14")).toBe("lundi 14 décembre");
  });

  it("met un lien par lundi dans le modèle", () => {
    const md = mondayChoicesMarkdown("https://x.fr/demarrage/t", ["2026-12-14", "2026-12-21"]);
    expect(fillTemplate("Choisissez :\n\n{{choix_lundi}}\n\nMerci", { choix_lundi: md })).toBe(
      "Choisissez :\n\n- [lundi 14 décembre](https://x.fr/demarrage/t?date=2026-12-14)\n- [lundi 21 décembre](https://x.fr/demarrage/t?date=2026-12-21)\n\nMerci",
    );
  });
});
