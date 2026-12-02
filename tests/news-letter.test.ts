import { describe, expect, it } from "vitest";

import { isNewsDay, newsBrief, newsLabel } from "@/modules/ai-team/lib/news-letter";

const p = (date: string, hour = 10, weekday = 1) => ({ date, hour, weekday, dayOfMonth: Number(date.slice(8, 10)) });

describe("la lettre des nouveautés de Malo (03/12/2026)", () => {
  it("se prépare le premier lundi des mois pairs, dès 9 h", () => {
    expect(isNewsDay(p("2026-12-07"))).toBe(true); // premier lundi de décembre
    expect(isNewsDay(p("2027-02-01"))).toBe(true); // premier lundi de février
    expect(isNewsDay(p("2026-12-07", 8))).toBe(false); // trop tôt
    expect(isNewsDay(p("2026-12-14"))).toBe(false); // deuxième lundi
    expect(isNewsDay(p("2026-11-02"))).toBe(false); // mois impair
    expect(isNewsDay(p("2026-12-08", 10, 2))).toBe(false); // un mardi
  });

  it("couvre les deux mois écoulés, à cheval sur l'année au besoin", () => {
    expect(newsLabel("2026-12-07")).toBe("octobre-novembre 2026");
    expect(newsLabel("2027-02-01")).toBe("décembre 2026-janvier 2027");
    expect(newsLabel("2027-04-05")).toBe("février-mars 2027");
  });

  it("donne à Claude les nouveautés livrées et la forme attendue, sans rien inventer", () => {
    const brief = newsBrief(
      [
        { title: "Messagerie par chantier", description: "Une conversation   par chantier.\nPhotos et PDF.", type: "feature" },
        { title: "Export des heures plus rapide", description: "", type: "evolution" },
      ],
      "octobre-novembre 2026",
    );
    expect(brief).toContain("- Messagerie par chantier : Une conversation par chantier. Photos et PDF.");
    expect(brief).toContain("- Export des heures plus rapide (amélioration)");
    expect(brief).toContain("« Nouveautés · octobre-novembre 2026 »");
    expect(brief).toContain("Ne parle que de ce qui est listé ci-dessus.");
  });
});
