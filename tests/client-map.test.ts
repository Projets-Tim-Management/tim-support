import { describe, expect, it, vi } from "vitest";

const geocode = vi.fn(async (source: string) => ({ lat: 50.6, lng: 4.6, city: "Mont-Saint-Guibert", postcode: "1435", label: source, source }));
vi.mock("@/core/lib/geocode", async (orig) => ({ ...(await orig<typeof import("@/core/lib/geocode")>()), geocode: (s: string) => geocode(s) }));
const { geocodeClient } = await import("@/core/hooks/geocodeClient");
const { unplacedReason } = await import("@/admin/dashboard/data-home");

const run = (data: Record<string, unknown>, originalDoc: Record<string, unknown>) => (geocodeClient as unknown as (a: { data: unknown; originalDoc: unknown }) => Promise<Record<string, unknown>>)({ data, originalDoc });

describe("les clients hors de la carte (14/12/2026)", () => {
  it("disent pourquoi", () => {
    expect(unplacedReason(null)).toBe("adresse de facturation absente");
    expect(unplacedReason("  ")).toBe("adresse de facturation absente");
    expect(unplacedReason("pibled@instalclim.fr")).toBe("un e-mail à la place de l'adresse");
    expect(unplacedReason("Mont-Saint-Guibert, Belgique")).toBe("adresse introuvable");
  });
});

describe("le point d'une fiche", () => {
  it("même adresse et point trouvé : pas de nouvelle recherche", async () => {
    geocode.mockClear();
    const geo = { lat: 48.8, lng: 2.3, source: "1 rue X, Paris" };
    const out = await run({ companyName: "A" }, { billingAddress: "1 rue X, Paris", geo });
    expect(geocode).not.toHaveBeenCalled();
    expect(out.geo).toBeUndefined();
  });
  it("même adresse mais aucun point (panne passée) : on retente", async () => {
    geocode.mockClear();
    const out = await run({ companyName: "CTSM" }, { billingAddress: "Mont-Saint-Guibert, Belgique", geo: { lat: null, lng: null, source: "Mont-Saint-Guibert, Belgique" } });
    expect(geocode).toHaveBeenCalledWith("Mont-Saint-Guibert, Belgique");
    expect(out.geo).toMatchObject({ lat: 50.6, lng: 4.6 });
  });
});
