import { describe, expect, it } from "vitest";

import {
  adToCreative,
  buildCampaignData,
  dayMetric,
  dayRange,
  lastDays,
  metricSeries,
  summarizeVisuals,
  verdict,
  type MetricRow,
} from "@/modules/ads/lib/campaign-results";

// Deux visuels publiés (C20 en 2 ensembles, C17), plus une pub créée ailleurs.
const ADS = { "20:video:0": "a1", "20:video:1": "a2", "17:video:0": "b1" };
const CREAS = [
  { id: 20, hook: "Devant la palissade" },
  { id: 17, hook: "Vendredi soir" },
];
const ROWS: MetricRow[] = [
  { day: "2026-12-01", externalId: "a1", spend: 10, impressions: 1000, clicks: 100 },
  { day: "2026-12-01", externalId: "a2", spend: 5, impressions: 500, clicks: 20, siteLeads: 1 },
  { day: "2026-12-03", externalId: "a1", spend: 20, impressions: 2000, clicks: 40 },
  { day: "2026-12-01", externalId: "b1", spend: 2, impressions: 600, clicks: 30 },
  { day: "2026-12-02", externalId: "zz", name: "Pub manuelle", spend: 1, impressions: 10, clicks: 1 },
];

describe("campaign-results", () => {
  it("dayRange couvre les jours sans trou, bornes comprises", () => {
    expect(dayRange("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });

  it("adToCreative relie la pub Meta à sa créa", () => {
    const m = adToCreative(ADS);
    expect(m.get("a2")).toBe("20");
    expect(m.get("b1")).toBe("17");
    expect(adToCreative(null).size).toBe(0);
  });

  it("buildCampaignData regroupe par visuel, comble les jours et trie par dépense", () => {
    const data = buildCampaignData(ROWS, ADS, CREAS, "2026-12-04");
    expect(data.days).toEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
    expect(data.visuals.map((v) => v.label)).toEqual(["C20", "C17", "Pub manuelle"]);
    const c20 = data.visuals[0];
    expect(c20.creative?.hook).toBe("Devant la palissade");
    expect(c20.adIds.sort()).toEqual(["a1", "a2"]);
    expect(c20.days[0]).toMatchObject({ spend: 15, impressions: 1500, clicks: 120, siteLeads: 1 });
    expect(c20.days[1]).toMatchObject({ spend: 0, impressions: 0 });
    expect(data.visuals[2].key).toBe("ad:zz");
    expect(buildCampaignData([], ADS, CREAS, "2026-12-04")).toEqual({ days: [], visuals: [] });
  });

  it("summarizeVisuals calcule les taux sur les sommes et attribue les badges", () => {
    const data = buildCampaignData(ROWS, ADS, CREAS, "2026-12-04");
    const { visuals, campaign } = summarizeVisuals(data, data.days);
    expect(campaign).toMatchObject({ spend: 38, impressions: 4110, clicks: 191, siteLeads: 1 });
    const [c20, c17, manual] = visuals;
    // 160 clics / 3500 impressions, pas la moyenne des taux quotidiens.
    expect(c20.rates.ctr).toBeCloseTo(160 / 3500);
    expect(c20.spendShare).toBeCloseTo(35 / 38);
    expect(c20.badges).toContain("Le plus de demandes");
    // C17 : 5 % de clics sur 600 impressions, meilleur que C20 (4,6 %).
    expect(c17.badges).toContain("Meilleur taux de clic");
    expect(c17.badges).toContain("Clic le moins cher");
    // Trop peu de volume : jamais comparé.
    expect(manual.badges).toEqual([]);
  });

  it("summarizeVisuals ne retient que la période et marque les visuels inactifs", () => {
    const data = buildCampaignData(ROWS, ADS, CREAS, "2026-12-04");
    const { visuals } = summarizeVisuals(data, lastDays(data.days, 2));
    expect(visuals.find((v) => v.label === "C20")?.counts.spend).toBe(20);
    expect(visuals.find((v) => v.label === "C17")?.active).toBe(false);
    // Un seul visuel éligible : pas de « meilleur » sans comparaison.
    expect(visuals.flatMap((v) => v.badges)).toEqual([]);
  });

  it("metricSeries : une valeur par visuel et par jour, taux de campagne sur les sommes", () => {
    const data = buildCampaignData(ROWS, ADS, CREAS, "2026-12-04");
    const rows = metricSeries(data, data.days, "ctr");
    expect(rows[0].campaign).toBeCloseTo(150 / 2100);
    expect(rows[0]["crea:20"]).toBeCloseTo(120 / 1500);
    // Un jour sans impression n'a pas de taux.
    expect(rows[3].campaign).toBeNull();
    // 10 impressions : trop peu pour tracer un taux de visuel ce jour-là.
    expect(rows[1]["ad:zz"]).toBeNull();
    expect(metricSeries(data, data.days, "spend")[0]["crea:20"]).toBe(15);
  });

  it("dayMetric masque les taux d'un jour à faible volume, pas les comptes", () => {
    const c = { spend: 1, impressions: 1, clicks: 1, siteLeads: 0, qualifiedLeads: 0, won: 0 };
    expect(dayMetric(c, "ctr")).toBeNull();
    expect(dayMetric(c, "cpc")).toBeNull();
    expect(dayMetric(c, "clicks")).toBe(1);
  });

  it("verdict dit quel visuel porte la campagne", () => {
    const data = buildCampaignData(ROWS, ADS, CREAS, "2026-12-04");
    const { visuals } = summarizeVisuals(data, data.days);
    expect(verdict(visuals)).toBe("C20 porte 92 % de la dépense, 4,6 % de clics. Les demandes viennent de C20 (1).");
    expect(verdict([])).toBeNull();
  });
});
