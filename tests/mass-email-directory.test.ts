import { describe, expect, it } from "vitest";

import { contactDirectory } from "@/modules/marketing/lib/mass-email-server";

/** Une base en mémoire : `find` rend les fiches de la collection demandée. */
const base = (data: Record<string, Record<string, unknown>[]>) => ({ find: async ({ collection }: { collection: string }) => ({ docs: data[collection] ?? [] }) }) as never;

describe("l'annuaire de l'e-mail de masse connaît le profil et l'état de chacun (03/12/2026)", () => {
  it("porte le profil de licence et l'état « Inactif dans TIM » d'un utilisateur, rattaché à sa fiche", async () => {
    const dir = await contactDirectory(
      base({
        "partner-clients": [{ id: 1, companyName: "Aralia", clientStatus: "actif", email: "contact@aralia.eu" }],
        "client-contacts": [
          { email: "Chef@Aralia.eu", firstName: "Nicolas", lastName: "Gérard", client: 1, licenceProfile: "chefChantier", timInactive: false },
          { email: "ancien@aralia.eu", firstName: "Paul", client: 1, licenceProfile: "compagnon", timInactive: true },
        ],
        "client-portal-accounts": [{ email: "chef@aralia.eu", firstName: "N.", client: 1 }],
        "email-suppressions": [{ email: "ancien@aralia.eu" }],
      }),
    );
    const byEmail = new Map(dir.map((e) => [e.email, e]));
    expect(byEmail.get("chef@aralia.eu")).toMatchObject({ profile: "chefChantier", inactive: false, company: "Aralia", status: "actif", name: "Nicolas Gérard" });
    expect(byEmail.get("ancien@aralia.eu")).toMatchObject({ profile: "compagnon", inactive: true, suppressed: true });
    // L'adresse de la fiche, sans utilisateur derrière : sans profil.
    expect(byEmail.get("contact@aralia.eu")).toMatchObject({ profile: null, inactive: false });
  });

  it("une fiche sans utilisateur TIM compte son contact principal comme admin (le plus ancien, sinon l'adresse de la fiche)", async () => {
    const dir = await contactDirectory(
      base({
        "partner-clients": [
          { id: 1, companyName: "Prospect A", clientStatus: "nouvelle", email: "info@a.fr" },
          { id: 2, companyName: "Prospect B", clientStatus: "demo-programmee", email: "info@b.fr" },
          { id: 3, companyName: "Client C", clientStatus: "actif", email: "info@c.fr" },
        ],
        "client-contacts": [
          { id: 12, email: "second@a.fr", client: 1 },
          { id: 11, email: "Dirigeant@a.fr", firstName: "Anne", client: 1 },
          { id: 13, email: "chef@c.fr", client: 3, licenceProfile: "chefChantier" },
          { id: 14, email: "gerant@c.fr", client: 3 },
        ],
      }),
    );
    const byEmail = new Map(dir.map((e) => [e.email, e]));
    expect(byEmail.get("dirigeant@a.fr")).toMatchObject({ profile: "admin", principal: true });
    expect(byEmail.get("second@a.fr")).toMatchObject({ profile: null, principal: false });
    expect(byEmail.get("info@a.fr")).toMatchObject({ profile: null, principal: false });
    // Aucun contact : l'adresse de la fiche en tient lieu.
    expect(byEmail.get("info@b.fr")).toMatchObject({ profile: "admin", principal: true });
    // Une fiche avec des utilisateurs TIM garde ses vrais profils : personne n'est promu.
    expect(byEmail.get("gerant@c.fr")).toMatchObject({ profile: null, principal: false });
    expect(byEmail.get("info@c.fr")).toMatchObject({ profile: null, principal: false });
  });
});
