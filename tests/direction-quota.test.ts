import { describe, expect, it } from "vitest";

import { parseChiefTasks } from "@/modules/ai-team/lib/com-weekly";
import { crmTaskContent, crmTaskKind } from "@/modules/ai-team/lib/crm-handoff";
import { isExemptRequest, weekStart, WEEKLY_TASKS_PER_CHIEF } from "@/modules/ai-team/lib/direction-quota";
import { isLeadAlert } from "@/modules/ai-team/lib/pipeline-agent";

/**
 * Le plafond de « Mes tâches » (12/12/2026) : 2 tâches par chef et par semaine, hors alertes, vitrine, lettre et
 * règles des articles ; le commercial au cas par cas va sur la fiche du CRM.
 */
describe("plafond de « Mes tâches »", () => {
  it("2 par chef", () => expect(WEEKLY_TASKS_PER_CHIEF).toBe(2));

  it("ne compte pas les alertes ni les circuits à part", () => {
    expect(isExemptRequest({ title: "🔴 Urgent — Répondre à X", origin: "agent" })).toBe(true);
    expect(isExemptRequest({ title: "Budget Meta dépassé", origin: "alerte" })).toBe(true);
    expect(isExemptRequest({ title: "Site vitrine : calculette", origin: "agent" })).toBe(true);
    expect(isExemptRequest({ title: "Lettre des nouveautés — octobre-novembre 2026", origin: "agent" })).toBe(true);
    expect(isExemptRequest({ title: "Règles des articles : 3 à trancher", origin: "agent" })).toBe(true);
    expect(isExemptRequest({ title: "Tester un groupe d'annonces en exact", origin: "revue" })).toBe(false);
  });

  it("la semaine commence le lundi 0 h, heure de Paris", () => {
    expect(weekStart(new Date("2026-12-12T10:00:00Z")).toISOString()).toBe("2026-12-06T23:00:00.000Z");
    expect(weekStart(new Date("2026-12-06T22:30:00Z")).toISOString()).toBe("2026-11-29T23:00:00.000Z");
    expect(weekStart(new Date("2026-12-06T23:30:00Z")).toISOString()).toBe("2026-12-06T23:00:00.000Z");
  });

  it("Jordan : des tâches de fond, au plus le nombre de places, jamais une fiche client", () => {
    const text = `<taches>${JSON.stringify([
      { type: "a-faire", titre: "Revoir le déroulé des essais", pourquoi: "3 essais sur 5 finis sans décision", lien: "/admin/collections/partner-clients", etapes: ["Ouvrir", "Modifier"] },
      { type: "a-faire", titre: "Appeler Berthouly", pourquoi: "bloqué", lien: "/admin/collections/partner-clients/33", etapes: ["Appeler"] },
      { type: "question", titre: "Offre annuelle ?", pourquoi: "2 prospects l'ont demandée", question: "On la propose ? Je recommande oui." },
      { type: "a-faire", titre: "Troisième", pourquoi: "x", etapes: ["y"] },
    ])}</taches>`;
    expect(parseChiefTasks(text, 2).map((t) => t.title)).toEqual(["Revoir le déroulé des essais", "Offre annuelle ?"]);
    expect(parseChiefTasks(text, 0)).toEqual([]);
    expect(parseChiefTasks("<taches>pas du json</taches>", 2)).toEqual([]);
  });
});

describe("le commercial au cas par cas va dans le CRM", () => {
  it("seule l'alerte de Nathan (lead sans réponse) reste dans « Mes tâches »", () => {
    expect(isLeadAlert("com-pipeline", "🔴 Urgent — Répondre à X : demande sans réponse depuis 1 h ouvrées")).toBe(true);
    expect(isLeadAlert("com-essais", "🔴 Urgent — Appeler Aralia")).toBe(false);
    expect(isLeadAlert("chef-com", "Appeler EPMC")).toBe(false);
    expect(isLeadAlert("com-pipeline", "Relancer Gagneraud")).toBe(false);
  });

  it("le genre de tâche et son détail", () => {
    expect(crmTaskKind("🔴 Urgent — Appeler Aralia")).toBe("appel");
    expect(crmTaskKind("Envoyer le devis à EPMC")).toBe("email");
    expect(crmTaskKind("Préparer le bilan d'essai")).toBe("a-faire");
    expect(crmTaskContent({ url: "", title: "Appeler", why: "essai fini", steps: ["Appeler le directeur", "Noter"], message: "Bonjour…", from: "Jordan" })).toBe("Proposé par Jordan : essai fini\n\nÉtapes :\n1. Appeler le directeur\n2. Noter\n\nMessage proposé :\nBonjour…");
  });
});
