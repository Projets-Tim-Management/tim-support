import { describe, expect, it } from "vitest";

import { batchesNeeded, GMAIL_CLIP_BYTES, PER_BATCH, PER_DOMAIN, PER_STRICT_PROVIDER, htmlBytes, pauseReason, pickBatch, reputationCounts, sinceBaseline, type QueuedRecipient } from "@/modules/marketing/lib/mass-email-pacing";

const r = (email: string, status: QueuedRecipient["status"] = "pending"): QueuedRecipient => ({ email, firstName: null, status });
const many = (n: number, domain: string) => Array.from({ length: n }, (_, i) => r(`p${i}@${domain}`));

describe("l'e-mail de masse part par lots (03/12/2026)", () => {
  it("un lot ne dépasse jamais le plafond global", () => {
    const list = ["a.fr", "b.fr", "c.fr", "d.fr", "e.fr", "f.fr"].flatMap((d) => many(20, d));
    expect(pickBatch(list)).toHaveLength(PER_BATCH);
  });

  it("plafonne chaque domaine, sans retenir les autres domaines", () => {
    const batch = pickBatch([...many(30, "etbh.fr"), ...many(3, "aralia.eu")]);
    expect(batch.filter((x) => x.email.endsWith("@etbh.fr"))).toHaveLength(PER_DOMAIN);
    expect(batch.filter((x) => x.email.endsWith("@aralia.eu"))).toHaveLength(3);
  });

  it("compte ensemble les domaines d'un même fournisseur strict (Orange = orange.fr + wanadoo.fr)", () => {
    const batch = pickBatch([...many(4, "orange.fr"), ...many(4, "wanadoo.fr"), ...many(10, "free.fr")]);
    expect(batch.filter((x) => /@(orange|wanadoo)\.fr$/.test(x.email))).toHaveLength(PER_STRICT_PROVIDER);
    expect(batch.filter((x) => x.email.endsWith("@free.fr"))).toHaveLength(PER_STRICT_PROVIDER);
  });

  it("ne reprend que les adresses en attente, et vide la file au fil des lots", () => {
    expect(pickBatch([r("a@x.fr", "sent"), r("b@x.fr", "suppressed"), r("c@x.fr")]).map((x) => x.email)).toEqual(["c@x.fr"]);
    let list = many(130, "x.fr").concat(many(20, "orange.fr"));
    let lots = 0;
    while (list.some((x) => x.status === "pending")) {
      const sent = new Set(pickBatch(list).map((x) => x.email));
      list = list.map((x) => (sent.has(x.email) ? { ...x, status: "sent" } : x));
      lots += 1;
      expect(lots).toBeLessThan(50);
    }
    expect(list.every((x) => x.status === "sent")).toBe(true);
  });
});

describe("la campagne s'arrête d'elle-même si les rejets ou les plaintes grimpent", () => {
  it("ne juge pas avant assez d'envois", () => {
    expect(pauseReason({ sent: 10, bounced: 5, spam: 2 })).toBeNull();
  });
  it("s'arrête au-delà de 5 % de rejets ou de 0,3 % de plaintes, continue en dessous", () => {
    expect(pauseReason({ sent: 100, bounced: 6, spam: 0 })).toMatch(/6 adresses inexistantes sur 100/);
    expect(pauseReason({ sent: 100, bounced: 5, spam: 0 })).toBeNull();
    expect(pauseReason({ sent: 200, bounced: 0, spam: 1 })).toMatch(/1 plainte pour spam/);
    expect(pauseReason({ sent: 400, bounced: 0, spam: 1 })).toBeNull();
  });
});

describe("le poids d'un e-mail", () => {
  it("compte les octets (accents compris) et connaît la limite de Gmail", () => {
    expect(htmlBytes("é")).toBe(2);
    expect(GMAIL_CLIP_BYTES).toBe(102 * 1024);
  });
});

describe("ne compte que ce qui abîme la réputation (revue Brevo du 03/12/2026)", () => {
  it("les rejets définitifs et les plaintes, une fois par adresse servie ; pas les blocages ni les rejets temporaires", () => {
    const events = [
      { event: "hardBounces", email: "a@x.fr" },
      { event: "hardBounces", email: "A@x.fr" },
      { event: "blocked", email: "b@x.fr" },
      { event: "softBounces", email: "c@x.fr" },
      { event: "spam", email: "d@x.fr" },
      { event: "hardBounces", email: "autre-campagne@x.fr" },
    ];
    expect(reputationCounts(events, ["a@x.fr", "b@x.fr", "c@x.fr", "d@x.fr"])).toEqual({ bounced: 1, spam: 1 });
  });

  it("13 bloqués sur 130 envois (la semaine réelle) ne suspendent pas la campagne", () => {
    const sentTo = Array.from({ length: 130 }, (_, i) => `p${i}@x.fr`);
    const events = sentTo.slice(0, 13).map((email) => ({ event: "blocked", email }));
    expect(pauseReason({ sent: 130, ...reputationCounts(events, sentTo) })).toBeNull();
  });
});

describe("le nom affiché de l'expéditeur (03/12/2026)", async () => {
  const { formatFrom } = await import("@/modules/marketing/lib/mass-email");
  it("prend le nom choisi, sinon celui de Brevo, sinon l'adresse seule", () => {
    expect(formatFrom("info@tim-management.fr", "TIM Management", "Export - TIM Management")).toBe('"TIM Management" <info@tim-management.fr>');
    expect(formatFrom("info@tim-management.fr", "  ", "Export - TIM Management")).toBe('"Export - TIM Management" <info@tim-management.fr>');
    expect(formatFrom("info@tim-management.fr", "", null)).toBe("info@tim-management.fr");
  });
  it("nettoie ce qui pourrait casser l'en-tête", () => {
    expect(formatFrom("a@b.fr", 'Pirate"\r\nBcc: x@y.fr <z>', null)).toBe('"Pirate Bcc: x@y.fr z" <a@b.fr>');
    expect(formatFrom("a@b.fr", "x".repeat(100), null)).toBe(`"${"x".repeat(70)}" <a@b.fr>`);
  });
});

describe("e-mail de masse : durée annoncée et reprise (02/12/2026)", () => {
  it("compte les réveils plafonds compris : 200 adresses Orange ne partent pas en 4 lots", () => {
    expect(batchesNeeded(Array.from({ length: 200 }, (_, i) => `p${i}@orange.fr`))).toBe(40);
    expect(batchesNeeded(Array.from({ length: 100 }, (_, i) => `p${i}@d${i}.fr`))).toBe(2);
    expect(batchesNeeded([])).toBe(0);
  });

  it("après une reprise, seuls les envois suivants sont jugés", () => {
    const before = { sent: 100, bounced: 8, spam: 0 };
    // Toujours 8 rejets sur 100 : sans point de départ, la campagne serait re-suspendue aussitôt.
    expect(pauseReason({ sent: 100, bounced: 8, spam: 0 })).not.toBeNull();
    expect(pauseReason(sinceBaseline({ sent: 150, bounced: 8, spam: 0 }, before))).toBeNull();
    expect(sinceBaseline({ sent: 150, bounced: 12, spam: 1 }, before)).toEqual({ sent: 50, bounced: 4, spam: 1 });
    expect(sinceBaseline({ sent: 10, bounced: 1, spam: 0 }, null)).toEqual({ sent: 10, bounced: 1, spam: 0 });
  });
});
