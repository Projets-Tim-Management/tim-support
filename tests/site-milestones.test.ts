import { describe, expect, it } from "vitest";

import { SITE_MILESTONES, siteMilestonesBlock } from "@/modules/ai-team/lib/site-milestones";

/**
 * Les repères datés du site joints à chaque agent (nouveau site du 11/12/2026) :
 * présents dès le jour J, avec le recul en jours, jamais annoncés en avance.
 */
describe("repères datés du site", () => {
  it("rien avant la date", () => {
    expect(siteMilestonesBlock(new Date("2026-12-10T12:00:00+01:00"))).toBe("");
  });

  it("le jour même, avec la mise en ligne et la rupture GA4", () => {
    const b = siteMilestonesBlock(new Date("2026-12-11T15:00:00+01:00"));
    expect(b).toContain("LES REPÈRES DATÉS DU SITE VITRINE");
    expect(b).toContain("11 décembre 2026 (aujourd'hui)");
    expect(b).toContain("Nouveau site vitrine");
    expect(b).toMatch(/Ne compare JAMAIS une période GA4/);
    expect(b).toContain("lp-section");
  });

  it("donne le recul en jours et regroupe les repères d'un même jour", () => {
    const b = siteMilestonesBlock(new Date("2027-01-08T09:00:00+01:00"));
    expect(b).toContain("(il y a 28 jours)");
    expect(b.match(/### /g)).toHaveLength(1);
    expect(b.match(/\n- /g)).toHaveLength(SITE_MILESTONES.length);
  });
});
