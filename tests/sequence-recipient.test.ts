import { describe, expect, it } from "vitest";

import { recipientFirstName } from "@/modules/marketing/lib/sequence-recipient";

/** « Bonjour Mario » reçu par Christelle Latour (Aralia, 16/12/2026) : le prénom suit l'adresse, pas l'ordre des contacts. */
describe("le prénom d'une relance", () => {
  const aralia = [
    { firstName: "Mario", email: "mario.veron@example.com" },
    { firstName: "Christelle", email: "clatour@aralia.eu" },
  ];

  it("est celui du contact qui porte l'adresse du destinataire", () => {
    expect(recipientFirstName(aralia, "clatour@aralia.eu")).toBe("Christelle");
    expect(recipientFirstName(aralia, " CLatour@Aralia.eu ")).toBe("Christelle");
  });

  it("manque plutôt que d'être celui d'un autre", () => {
    expect(recipientFirstName(aralia, "direction@aralia.eu")).toBeUndefined();
    expect(recipientFirstName(aralia, "")).toBeUndefined();
    expect(recipientFirstName([{ firstName: "  ", email: "a@b.fr" }], "a@b.fr")).toBeUndefined();
  });
});
