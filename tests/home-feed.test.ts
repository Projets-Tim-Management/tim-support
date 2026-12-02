import { describe, expect, it } from "vitest";

import { feedItem } from "@/admin/dashboard/data-feed";
import { when } from "@/admin/dashboard/OpportunityFeed";

const at = "2026-12-02T09:00:00.000Z";
const item = (a: Parameters<typeof feedItem>[0]) => feedItem({ occurredAt: at, ...a }, "Dupont BTP", "/admin/collections/partner-clients/7");

describe("activité commerciale de l'accueil", () => {
  it("reconnaît un lead entrant et un changement d'étape", () => {
    expect(item({ id: 1, type: "systeme", title: "Lead reçu du site vitrine", content: "Demande de démo. 20 salariés." })).toMatchObject({ kind: "lead", label: "Nouveau lead", text: "Demande de démo." });
    expect(item({ id: 2, type: "systeme", title: "Opportunité créée" })).toMatchObject({ kind: "lead", text: "Opportunité créée" });
    expect(item({ id: 3, type: "systeme", title: "Étape : Nouvelle → Démo programmée" })).toMatchObject({ kind: "etape", text: "Nouvelle → Démo programmée" });
  });

  it("montre la première phrase d'une note, sans mise en forme", () => {
    expect(item({ id: 4, type: "note", content: "**Rappelé** le gérant ! Il veut un devis. Relance lundi." })).toMatchObject({ kind: "note", text: "Rappelé le gérant !" });
    expect(item({ id: 9, type: "note", content: "Sans point final" })).toMatchObject({ text: "Sans point final" });
  });

  it("distingue un e-mail reçu et une tâche faite, et mène à la fiche", () => {
    expect(item({ id: 5, type: "email", title: "Re: devis", emailDirection: "recu" })).toMatchObject({ label: "E-mail reçu", text: "Re: devis", href: "/admin/collections/partner-clients/7" });
    expect(item({ id: 6, type: "tache", title: "Appeler", done: true }).label).toBe("Tâche faite");
  });

  it("date à l'heure de Paris : l'heure aujourd'hui, hier, sinon le jour", () => {
    const now = Date.parse("2026-12-02T15:00:00Z");
    expect(when("2026-12-02T09:05:00Z", now)).toBe("10:05");
    expect(when("2026-12-01T20:00:00Z", now)).toBe("hier");
    expect(when("2026-11-28T10:00:00Z", now)).toBe("28 nov.");
    // Le lundi qui suit le passage à l'heure d'été, entre 0 h et 1 h : la veille reste « hier ».
    const lundi = Date.parse("2026-03-29T22:30:00Z"); // lundi 30 mars, 0 h 30 à Paris
    expect(when("2026-03-29T08:00:00Z", lundi)).toBe("hier");
  });
});
