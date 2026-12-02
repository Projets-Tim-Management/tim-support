import { describe, expect, it, vi } from "vitest";

import { feedItem } from "@/admin/dashboard/data-feed";
import { newRequesters } from "@/modules/dev/hooks/need-journal";

describe("besoin ajouté sur une opportunité", () => {
  it("ne retient que les nouveaux demandeurs", () => {
    expect(newRequesters([1, { id: 2 }, 3], [1])).toEqual([2, 3]);
    expect(newRequesters([1, 2], [{ id: 2 }, 1])).toEqual([]);
    expect(newRequesters([4, 4], undefined)).toEqual([4]);
    expect(newRequesters(undefined, [1])).toEqual([]);
  });

  it("apparaît dans l'activité commerciale", () => {
    expect(feedItem({ id: 1, type: "systeme", title: "Besoin ajouté : « Export Silae »", occurredAt: "2026-12-02T09:00:00Z" }, "Dupont BTP", "/x")).toMatchObject({
      kind: "besoin",
      label: "Besoin",
      text: "« Export Silae »",
    });
  });
});

describe("la ligne « Besoin ajouté » et l'accueil parlent la même langue (revue du 03/12/2026)", async () => {
  const { NEED_TITLE_PREFIX } = await import("@/modules/dev/hooks/need-journal");
  it("un titre écrit par le hook est reconnu par le fil d'activité", () => {
    const title = `${NEED_TITLE_PREFIX}« Export Silae »`;
    expect(feedItem({ id: 1, type: "systeme", title, occurredAt: "2026-12-02T09:00:00Z" }, "X", "/x")).toMatchObject({ kind: "besoin", text: "« Export Silae »" });
  });
});

describe("pas de faux « Besoin ajouté » (02/12/2026)", async () => {
  const { journalNeeds } = await import("@/modules/dev/hooks/need-journal");
  it("une fusion ou une duplication (contexte marqué) n'écrit rien dans l'historique", async () => {
    const create = vi.fn();
    const req = { payload: { create }, context: {} };
    const args = { doc: { id: 9, title: "Export", opportunities: [3] }, previousDoc: { opportunities: [] }, operation: "update", req, context: { skipNeedJournal: true } };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await journalNeeds(args as any);
    expect(create).not.toHaveBeenCalled();
  });
});
