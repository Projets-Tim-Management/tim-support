import { describe, expect, it } from "vitest";

import { onSlot, TICK_MINUTES } from "@/core/lib/cron-guard";

const at = (h: number, m: number) => new Date(Date.UTC(2026, 11, 1, h, m, 3));

describe("les créneaux du réveil toutes les 5 minutes", () => {
  it("le réveil part toutes les 5 minutes", () => {
    expect(TICK_MINUTES).toBe(5);
  });

  it("ouvre le créneau à l'heure dite", () => {
    expect(onSlot(at(10, 0), 60)).toBe(true);
    expect(onSlot(at(10, 15), 15)).toBe(true);
    expect(onSlot(at(10, 30), 30)).toBe(true);
    expect(onSlot(at(10, 20), 10)).toBe(true);
  });

  it("garde son créneau avec un peu de retard (10 h 16 pour 10 h 15)", () => {
    expect(onSlot(at(10, 16), 15)).toBe(true);
    expect(onSlot(at(10, 34), 30)).toBe(true);
    expect(onSlot(at(11, 1), 60)).toBe(true);
  });

  it("ne l'ouvre pas aux autres réveils", () => {
    expect(onSlot(at(10, 5), 15)).toBe(false);
    expect(onSlot(at(10, 35), 30)).toBe(false);
    expect(onSlot(at(10, 25), 10)).toBe(false);
    expect(onSlot(at(10, 45), 60)).toBe(false);
  });
});
