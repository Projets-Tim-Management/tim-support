import { describe, expect, it } from "vitest";

import { actualMonths, averageCosts, firstBilledMonth, monthlyLicencesHT } from "@/modules/analytics/lib/forecast-load";
import {
  addMonths,
  cascadeSteps,
  computeForecast,
  emptyScenario,
  forecastBlock,
  lineValue,
  monthsBetween,
  sanitizeLines,
  sanitizeProspects,
  scenarioFromDoc,
  summarize,
  type ForecastBase,
  type ForecastLine,
  type ForecastScenario,
} from "@/modules/analytics/lib/forecast";
import type { Expense } from "@/modules/analytics/lib/expenses";

const base = (over: Partial<ForecastBase> = {}): ForecastBase => ({
  from: "2026-12",
  clients: [
    { id: "1", name: "Alpha", mrr: 1000, start: "2026-01", end: null },
    { id: "2", name: "Bêta", mrr: 500, start: "2027-01", end: null },
    { id: "3", name: "Gamma", mrr: 200, start: "2025-06", end: "2027-02" },
  ],
  prospects: [
    { id: "10", name: "Essai", mrr: 400, status: "en-test", month: "2027-02", trialEnd: "2027-01-20" },
    { id: "11", name: "Signature", mrr: 100, status: "en-signature", month: "2027-01", trialEnd: null },
  ],
  costs: [
    { poste: "Salaires", monthly: 1500 },
    { poste: "Google Ads", monthly: 600 },
  ],
  costWindow: "sept. – nov. 2026",
  actuals: [],
  notes: [],
  ...over,
});

const line = (over: Partial<ForecastLine>): ForecastLine => ({ id: "x", kind: "cout", label: "", amount: 0, from: "2026-12", to: null, ...over });
const scenario = (over: Partial<ForecastScenario> = {}): ForecastScenario => ({ ...emptyScenario(), ...over });

describe("mois", () => {
  it("décale d'un mois à l'autre, à travers les années", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -2)).toBe("2026-11");
    expect(monthsBetween("2026-11", "2027-02")).toBe(3);
  });
});

describe("lineValue", () => {
  it("un salaire ajoute ses charges, sur sa période", () => {
    const l = line({ kind: "salaire", amount: 3000, charges: 45, from: "2027-03", to: "2027-05" });
    expect(lineValue(l, "2027-02")).toBe(0);
    expect(lineValue(l, "2027-03")).toBe(4350);
    expect(lineValue(l, "2027-06")).toBe(0);
  });
  it("une dépense ponctuelle ne compte que son mois", () => {
    const l = line({ kind: "cout-ponctuel", amount: 2000, from: "2027-01" });
    expect(lineValue(l, "2027-01")).toBe(2000);
    expect(lineValue(l, "2027-02")).toBe(0);
  });
  it("les nouveaux clients s'additionnent mois après mois, et restent après la fin des signatures", () => {
    const l = line({ kind: "clients", amount: 200, count: 2, from: "2027-01", to: "2027-02" });
    expect(lineValue(l, "2026-12")).toBe(0);
    expect(lineValue(l, "2027-01")).toBe(400);
    expect(lineValue(l, "2027-02")).toBe(800);
    expect(lineValue(l, "2027-06")).toBe(800);
  });
});

describe("computeForecast", () => {
  it("part des clients gagnés : chacun de son démarrage à sa résiliation", () => {
    const r = computeForecast(base({ prospects: [] }), scenario({ horizon: 12 }));
    const clients = r.revenue.find((x) => x.key === "clients")!;
    expect(r.months[0]).toBe("2026-12");
    expect(clients.values[0]).toBe(1200); // Alpha + Gamma
    expect(clients.values[1]).toBe(1700); // + Bêta en janvier
    expect(clients.values[3]).toBe(1500); // Gamma résilié après février
  });

  it("pondère les essais par leur chance de signer, à partir du mois prévu", () => {
    const r = computeForecast(base(), scenario({ trialProbability: 50 }));
    const trials = r.revenue.find((x) => x.key === "essais")!;
    expect(trials.values[0]).toBe(0);
    expect(trials.values[1]).toBe(90); // signature à 90 % en janvier
    expect(trials.values[2]).toBe(290); // + l'essai à 50 % en février
  });

  it("un essai réglé à la main garde sa chance et son mois", () => {
    const r = computeForecast(base(), scenario({ prospects: [{ client: "10", probability: 100, month: "2026-12" }] }));
    expect(r.revenue.find((x) => x.key === "essais")!.values[0]).toBe(400);
    expect(r.prospects.find((p) => p.id === "10")!.overridden).toBe(true);
  });

  it("modifie ou supprime un poste de dépenses à partir d'un mois", () => {
    const r = computeForecast(base(), scenario({ lines: [line({ id: "p", kind: "poste", poste: "Google Ads", amount: 0, from: "2027-02" })] }));
    const ads = r.costs.find((x) => x.key === "poste:Google Ads")!;
    expect(ads.values.slice(0, 3)).toEqual([600, 600, 0]);
  });

  it("calcule résultat, cumul, trésorerie, équilibre et alerte", () => {
    const b = base({ clients: [{ id: "1", name: "A", mrr: 1000, start: "2026-01", end: null }], prospects: [], costs: [{ poste: "Fixe", monthly: 1500 }] });
    const s = scenario({ horizon: 12, openingCash: 2000, cashAlert: 1000, lines: [line({ id: "c", kind: "clients", amount: 250, count: 1, from: "2027-01" })] });
    const r = computeForecast(b, s);
    expect(r.result.slice(0, 4)).toEqual([-500, -250, 0, 250]);
    expect(r.cumulative.slice(0, 3)).toEqual([-500, -750, -750]);
    expect(r.cash!.slice(0, 2)).toEqual([1500, 1250]);
    expect(r.breakEven).toBe("2027-02");
    expect(r.minCash).toEqual({ month: "2027-01", value: 1250 });
    expect(r.alertMonth).toBeNull();
    expect(computeForecast(b, { ...s, cashAlert: 1400 }).alertMonth).toBe("2027-01");
  });

  it("sans trésorerie de départ, pas de solde", () => {
    const r = computeForecast(base(), scenario());
    expect(r.cash).toBeNull();
    expect(r.minCash).toBeNull();
  });
});

describe("lecture en base", () => {
  it("écarte les lignes illisibles et borne les valeurs", () => {
    const lines = sanitizeLines([
      { id: "a", kind: "salaire", amount: "3000", from: "2027-03", charges: 150 },
      { kind: "inconnu", from: "2027-01" },
      { kind: "cout", amount: 10, from: "pas un mois" },
      { id: "b", kind: "cout", amount: -5, from: "2027-01", to: "2026-01" },
    ]);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ amount: 3000, charges: 100 });
    expect(lines[1]).toMatchObject({ amount: 0, to: null });
    expect(sanitizeProspects([{ client: 5, probability: 140, month: "2027-02" }, { client: 6 }])).toEqual([{ client: "5", probability: 100, month: "2027-02" }]);
  });
  it("ramène un document au scénario, avec des valeurs par défaut", () => {
    const s = scenarioFromDoc({ id: 3, name: "", horizon: 7, trialProbability: null, openingCash: 0, reference: true });
    expect(s).toMatchObject({ id: 3, name: "Sans nom", horizon: 12, trialProbability: 50, openingCash: 0, cashAlert: null, reference: true, lines: [] });
  });
});

describe("pour les agents", () => {
  it("résume le scénario et le met en quelques lignes", () => {
    const s = scenario({ name: "Réf", lines: [line({ id: "s", kind: "salaire", label: "Commercial", amount: 3000, charges: 45, from: "2027-03" })] });
    const r = computeForecast(base(), s);
    const sum = summarize(r, s, new Date("2026-12-14T10:00:00Z"));
    expect(sum.months).toHaveLength(12);
    expect(sum.hypotheses.some((h) => h.includes("Commercial") && h.includes("45 %"))).toBe(true);
    const block = forecastBlock("Réf", sum, "2026-12-14T10:00:00Z");
    expect(block).toContain("PRÉVISIONNEL DE RÉFÉRENCE");
    expect(block).toContain("enregistré le 2026-12-14");
    expect(forecastBlock(null, sum, null)).toBe("");
  });
});

describe("le point de départ", () => {
  const exp = (month: string, poste: string, amount: number, kind: Expense["kind"] = "depense"): Expense => ({ id: `${month}${poste}${amount}`, date: `${month}-10`, month, label: poste, amount, amountTTC: amount, vat: 0, poste, kind, categories: [] });
  it("fait la moyenne par poste sur la fenêtre, sans les ponctuels ni les impôts", () => {
    const costs = averageCosts(
      [exp("2026-09", "Salaires", 1500), exp("2026-10", "Salaires", 1500), exp("2026-11", "Salaires", 1800), exp("2026-10", "Développement sous-traité", 9000), exp("2026-11", "Impôts", 500, "impot"), exp("2026-08", "Salaires", 99999)],
      ["2026-09", "2026-10", "2026-11"],
    );
    expect(costs).toEqual([{ poste: "Salaires", monthly: 1600 }]);
  });
  it("compte un client dès sa première facture, même avant le démarrage de son abonnement", () => {
    expect(firstBilledMonth("2027-01-04", ["2026-12-09"], "2026-12")).toBe("2026-12");
    expect(firstBilledMonth("2027-01-01", [], "2026-12")).toBe("2027-01");
    expect(firstBilledMonth(null, [], "2026-12")).toBe("2026-12");
  });
  it("compte les licences d'une fiche, remise annuelle comprise", () => {
    expect(monthlyLicencesHT({ licences: null, billingPeriod: null })).toBe(0);
  });
});

describe("hypothèses désactivées", () => {
  it("une hypothèse coupée ne compte ni dans le calcul ni pour les agents, mais reste enregistrée", () => {
    const sal = line({ id: "s", kind: "salaire", label: "Commercial", amount: 3000, charges: 45, from: "2027-03" });
    const on = computeForecast(base(), scenario({ lines: [sal] }));
    const offScenario = scenario({ lines: [{ ...sal, off: true }] });
    const off = computeForecast(base(), offScenario);
    const none = computeForecast(base(), scenario());
    expect(off.cumulative).toEqual(none.cumulative);
    expect(on.cumulative.at(-1)).toBeLessThan(none.cumulative.at(-1)!);
    expect(summarize(off, offScenario, new Date("2026-12-14T10:00:00Z")).hypotheses.some((h) => h.includes("Commercial"))).toBe(false);
    expect(sanitizeLines([{ ...sal, off: true }, sal])).toEqual([{ ...sal, off: true }, sal]);
  });
});

describe("cascadeSteps", () => {
  it("décompose le résultat de l'horizon, étapes qui s'additionnent jusqu'au cumul", () => {
    const r = computeForecast(base(), scenario({ lines: [line({ kind: "cout", label: "Salon", amount: 200, from: "2027-01" }), line({ kind: "recette", label: "Formation", amount: 300, from: "2027-01", to: "2027-01" })] }));
    const steps = cascadeSteps(r);
    expect(steps.map((x) => x.key)).toEqual(["clients", "essais", "recettes", "postes", "couts"]);
    expect(steps.find((x) => x.key === "postes")!.value).toBeLessThan(0);
    expect(steps.find((x) => x.key === "couts")!.value).toBeLessThan(0);
    expect(steps.reduce((a, x) => a + x.value, 0)).toBeCloseTo(r.cumulative.at(-1)!, 1);
  });
  it("omet les étapes nulles, sauf les clients et les dépenses de départ", () => {
    const r = computeForecast(base({ prospects: [], costs: [] }), scenario());
    expect(cascadeSteps(r)).toEqual([expect.objectContaining({ key: "clients" }), { key: "postes", label: "Dépenses actuelles", value: 0 }]);
  });
});

describe("actualMonths", () => {
  const h = (key: string, source: "axonaut" | "pennylane", total: number, expenses: number) => ({ key, source, total, expenses });
  it("un mois sans réponse est inconnu, pas zéro", () => {
    const rows = actualMonths([h("2026-09", "axonaut", 3000, 1200), h("2026-10", "pennylane", 4000, 1500)], ["2026-09", "2026-10", "2026-11"], { pennylaneDown: true, expensesRead: true });
    expect(rows).toEqual([
      { month: "2026-09", revenue: 3000, costs: 1200 },
      { month: "2026-10", revenue: null, costs: 1500 },
      { month: "2026-11", revenue: null, costs: null },
    ]);
  });
  it("sans dépenses lues, les coûts sont inconnus", () => {
    const rows = actualMonths([h("2026-10", "pennylane", 4000, 0)], ["2026-10"], { pennylaneDown: false, expensesRead: false });
    expect(rows).toEqual([{ month: "2026-10", revenue: 4000, costs: null }]);
  });
});
