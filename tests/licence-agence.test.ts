import { describe, expect, it } from "vitest";

import { buildHistoryEntry, detailSignature } from "@/modules/partner/lib/history";
import { contractPriceRows } from "@/modules/partner/lib/contract-vars";
import { licenceGaps } from "@/modules/marketing/lib/licence-gaps";
import { LICENCE_PROFILE_OPTIONS } from "@/modules/marketing/lib/onboarding";
import {
  BILLING_LINES,
  computeClientCA,
  LICENCE_BASE_PRICES,
  licenceLinesOf,
  offerSummary,
  PROFILS,
  tarifsMarkdown,
} from "@/modules/partner/lib/pricing";
import { regulLines } from "@/modules/partner/lib/regularisation";

/** Les agences facturées (16/12/2026) : 40 € HT par agence et par mois, prix fixe, qui s'ajoutent. */
describe("les agences", () => {
  it("coûtent 40 € chacune et s'ajoutent au CA", () => {
    expect(LICENCE_BASE_PRICES.agence).toBe(40);
    const r = computeClientCA(licenceLinesOf({ adminQty: 1, adminPrice: 39, agenceQty: 3 } as never));
    expect(r.caHT).toBe(39 + 3 * 40);
  });

  it("ne sont ni des licences ni dans le palier de remise", () => {
    // 5 licences + 4 agences : le palier reste à 0 % (il passerait à 10 % si les agences comptaient).
    const r = computeClientCA(licenceLinesOf({ compagnonQty: 5, agenceQty: 4 } as never));
    expect(r.totalLicences).toBe(5);
    expect(r.suggestedDiscountPct).toBe(0);
  });

  it("sont une ligne facturée, pas un profil de personne", () => {
    expect(BILLING_LINES.map((l) => l.key)).toContain("agence");
    expect(PROFILS.map((p) => p.key)).not.toContain("agence");
    expect(LICENCE_PROFILE_OPTIONS.map((o) => o.value)).not.toContain("agence");
  });

  it("n'entrent au contrat que si le client en paie, au prix par agence", () => {
    expect(contractPriceRows({ licences: { adminQty: 1 } }).map((r) => r.profile)).not.toContain("Agence");
    const row = contractPriceRows({ licences: { adminQty: 1, agenceQty: 2 } }).find((r) => r.profile === "Agence");
    expect(row?.unitPrice).toBe("40 € HT par mois et par agence");
  });

  it("ne s'annoncent dans la grille {{tarifs}} que si le client en a", () => {
    expect(tarifsMarkdown({})).not.toContain("Agence");
    expect(tarifsMarkdown({ adminQty: 1, agenceQty: 2 })).toContain("- Agence : 2 × 40 €");
  });

  it("apparaissent dans le résumé de l'offre pour les agents", () => {
    expect(offerSummary({ agenceQty: 2 }, null)).toBe("2 agences");
    expect(offerSummary({ modulePlanning: true, agenceQty: 1 }, null)).toBe("Planning · 1 agence");
  });

  it("ne manquent jamais dans le dossier des utilisateurs déclarés", () => {
    expect(licenceGaps({ licences: { adminQty: 1, agenceQty: 3 } }, ["admin"]).map((g) => g.key)).toEqual(["admin"]);
  });

  it("une ligne à 0 ne change pas la signature des fiches existantes", () => {
    const before = buildHistoryEntry({ adminQty: 1, adminPrice: 39 } as never, 10).detail as { key: string }[];
    expect(before.map((d) => d.key)).toContain("agence");
    expect(detailSignature(before)).toBe(detailSignature(before.filter((d) => d.key !== "agence")));
  });

  it("une agence ajoutée en cours de trimestre se régularise", () => {
    const lines = regulLines({
      moves: [{ at: "2026-01-20T10:00:00Z", profile: "agence", before: 1, after: 2, price: 40 }],
      licences: { agenceQty: 2 },
      periodStart: "2026-01-01",
      months: 3,
      now: new Date("2026-03-15T00:00:00Z"),
    });
    expect(lines.map((l) => [l.profile, l.licenceMonths, l.unitPrice])).toEqual([["agence", 3, 40]]);
  });
});
