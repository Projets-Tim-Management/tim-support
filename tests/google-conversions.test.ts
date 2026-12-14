import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { buildGoogleEvent, dataManagerError, googleConvConfig, googleConvEnabled, ingestBody, reachedAt, sendGoogleConversions, type GoogleEventIn } from "@/modules/ads/lib/google-conversions";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-14T10:00:00Z");
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const ENV = { GOOGLE_ADS_CUSTOMER_ID: "335-848-3794", GOOGLE_ADS_CONV_QUALIFIED_ID: "111", GOOGLE_ADS_CONV_WON_ID: "222", VERCEL_ENV: "production" };
const ev = (over: Partial<GoogleEventIn> = {}): GoogleEventIn => ({ step: "qualified", submissionId: "9", clientId: "42", gclid: "Cj0abc", clickAt: NOW - 10 * DAY, at: NOW - 5 * DAY, consent: true, email: " Jean@Exemple.FR ", ...over });

describe("la configuration des conversions Google", () => {
  it("demande le compte et les deux actions, chiffres seuls", () => {
    expect(googleConvConfig(ENV)).toEqual({ customerId: "3358483794", actions: { qualified: "111", won: "222" } });
    expect(googleConvConfig({ ...ENV, GOOGLE_ADS_CONV_WON_ID: "" })).toBeNull();
  });
  it("n'envoie qu'en production, sauf essai délibéré", () => {
    expect(googleConvEnabled(ENV)).toBe(true);
    expect(googleConvEnabled({ ...ENV, VERCEL_ENV: "preview" })).toBe(false);
    expect(googleConvEnabled({ ...ENV, VERCEL_ENV: undefined, GOOGLE_ADS_CONV_OUTSIDE_PRODUCTION: "1" })).toBe(true);
  });
});

describe("la date de passage d'étape", () => {
  const t = (day: number, to: string) => ({ at: day * DAY, to });
  it("prend le premier passage vers l'étape, même perdue ensuite", () => {
    expect(reachedAt("qualified", [t(5, "perdu"), t(3, "demo-programmee"), t(1, "nouveau")], 0, "perdu")).toBe(3 * DAY);
    expect(reachedAt("won", [t(3, "demo-programmee"), t(8, "actif")], 0, "actif")).toBe(8 * DAY);
  });
  it("née dans l'étape sans journal : sa création", () => {
    expect(reachedAt("qualified", [], 7, "demo-programmee")).toBe(7);
  });
  it("pas franchie, ou franchie sans trace datée : rien", () => {
    expect(reachedAt("won", [t(3, "demo-programmee")], 0, "demo-programmee")).toBeNull();
    expect(reachedAt("won", [t(3, "demo-programmee")], 0, "actif")).toBeNull();
    expect(reachedAt("qualified", [], 0, "nouveau")).toBeNull();
  });
});

describe("l'événement envoyé à Google", () => {
  it("avec l'accord « Publicité » : consentement accordé et e-mail haché", () => {
    const r = buildGoogleEvent(ev(), NOW);
    if ("skip" in r) throw new Error(r.skip);
    expect(r.transactionId).toBe("tim-42-qualified");
    expect(r.event).toEqual({
      transactionId: "tim-42-qualified",
      eventTimestamp: new Date(NOW - 5 * DAY).toISOString(),
      eventSource: "OTHER",
      adIdentifiers: { gclid: "Cj0abc" },
      consent: { adUserData: "CONSENT_GRANTED", adPersonalization: "CONSENT_GRANTED" },
      userData: { userIdentifiers: [{ emailAddress: sha("jean@exemple.fr") }] },
    });
  });
  it("sans l'accord : consentement refusé, pas d'e-mail", () => {
    const r = buildGoogleEvent(ev({ consent: false }), NOW);
    if ("skip" in r) throw new Error(r.skip);
    expect(r.event.consent).toEqual({ adUserData: "CONSENT_DENIED", adPersonalization: "CONSENT_DENIED" });
    expect(r.event).not.toHaveProperty("userData");
  });
  it("la valeur seulement pour le client signé", () => {
    const won = buildGoogleEvent(ev({ step: "won", value: 149.999 }), NOW);
    const q = buildGoogleEvent(ev({ value: 149 }), NOW);
    if ("skip" in won || "skip" in q) throw new Error("écarté");
    expect(won.event).toMatchObject({ conversionValue: 150, currency: "EUR" });
    expect(q.event).not.toHaveProperty("conversionValue");
  });
  it("jamais avant le clic, jamais au-delà de 90 jours ni dans le futur", () => {
    const before = buildGoogleEvent(ev({ at: NOW - 20 * DAY }), NOW);
    if ("skip" in before) throw new Error(before.skip);
    expect(before.at).toBe(NOW - 10 * DAY);
    expect(buildGoogleEvent(ev({ clickAt: NOW - 100 * DAY, at: NOW - 1 * DAY }), NOW)).toHaveProperty("skip");
    expect(buildGoogleEvent(ev({ at: NOW + DAY }), NOW)).toEqual({ skip: "date dans le futur" });
  });
  it("le corps vise le compte et l'action de l'étape", () => {
    const cfg = googleConvConfig(ENV)!;
    expect(ingestBody(cfg, "won", [{ a: 1 }], true)).toEqual({
      destinations: [{ operatingAccount: { accountType: "GOOGLE_ADS", accountId: "3358483794" }, productDestinationId: "222" }],
      encoding: "HEX",
      validateOnly: true,
      events: [{ a: 1 }],
    });
    expect(ingestBody(cfg, "qualified", [])).not.toHaveProperty("validateOnly");
  });
});

describe("le passage du cron", () => {
  const iso = (ms: number) => new Date(ms).toISOString();
  const fakePayload = (data: Record<string, unknown[]>) => {
    const created: Record<string, unknown>[] = [];
    return {
      created,
      payload: {
        find: vi.fn(async ({ collection }: { collection: string }) => ({ docs: data[collection] ?? [] })),
        create: vi.fn(async ({ data: d }: { data: Record<string, unknown> }) => created.push(d)),
        logger: { warn: vi.fn() },
      } as never,
    };
  };
  const base = () => ({
    "form-submissions": [
      { id: 1, gclid: "G1", createdAt: iso(NOW - 20 * DAY), adsConsent: true, answers: { email: "a@b.fr" } },
      { id: 2, gclid: "G2", createdAt: iso(NOW - 20 * DAY), adsConsent: null, answers: {} },
    ],
    "partner-clients": [
      { id: 10, formSubmission: 1, clientStatus: "actif", caPaye: 300, createdAt: iso(NOW - 20 * DAY) },
      { id: 20, formSubmission: 2, clientStatus: "demo-programmee", createdAt: iso(NOW - 20 * DAY) },
    ],
    "client-activities": [
      { client: 10, title: "Étape : Nouveau → Démo programmée", occurredAt: iso(NOW - 15 * DAY) },
      { client: 10, title: "Étape : En signature → Actif", occurredAt: iso(NOW - 2 * DAY) },
      { client: 20, title: "Étape : Nouveau → Démo programmée", occurredAt: iso(NOW - 3 * DAY) },
    ],
    "google-ads-conversions": [{ submission: 1, step: "qualified" }],
  });

  it("hors production, rien ne part", async () => {
    const { payload } = fakePayload(base());
    const post = vi.fn();
    const r = await sendGoogleConversions(payload, { now: new Date(NOW), env: { ...ENV, VERCEL_ENV: "preview" }, post: post as never });
    expect(r.active).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it("envoie ce qui est dû, une fois, et le note", async () => {
    const { payload, created } = fakePayload(base());
    const post = vi.fn(async () => ({ requestId: "R1" }));
    const r = await sendGoogleConversions(payload, { now: new Date(NOW), env: ENV, post: post as never });
    expect(r).toMatchObject({ active: true, sent: 2, skipped: 0, failed: 0 });
    const bodies = post.mock.calls.map((c) => (c as unknown[])[1] as { destinations: { productDestinationId: string }[]; events: { transactionId: string }[] });
    expect(bodies.map((b) => [b.destinations[0].productDestinationId, b.events.map((e) => e.transactionId)])).toEqual([
      ["111", ["tim-20-qualified"]],
      ["222", ["tim-10-won"]],
    ]);
    expect(created.map((c) => [c.transactionId, c.status, c.value ?? null])).toEqual([
      ["tim-20-qualified", "envoye", null],
      ["tim-10-won", "envoye", 300],
    ]);
  });

  it("un refus en bloc est repris un par un ; la conversion refusée n'est pas notée et repartira", async () => {
    const data = base();
    data["google-ads-conversions"] = [];
    const { payload, created } = fakePayload(data);
    const post = vi.fn(async (_u: string, body: { events: { transactionId: string }[] }) => {
      if (body.events.some((e) => e.transactionId === "tim-10-qualified")) throw Object.assign(new Error("400 invalide"), { status: 400 });
      return {};
    });
    const r = await sendGoogleConversions(payload, { now: new Date(NOW), env: ENV, post: post as never });
    expect(r).toMatchObject({ sent: 2, failed: 1 });
    expect(created.find((c) => c.transactionId === "tim-10-qualified")).toBeUndefined();
    expect(created.map((c) => c.transactionId).sort()).toEqual(["tim-10-won", "tim-20-qualified"]);
  });

  it("une panne de Google ne note rien : reprise au prochain passage", async () => {
    const { payload, created } = fakePayload(base());
    const post = vi.fn(async () => {
      throw Object.assign(new Error("503"), { status: 503 });
    });
    const r = await sendGoogleConversions(payload, { now: new Date(NOW), env: ENV, post: post as never });
    expect(r).toMatchObject({ sent: 0, failed: 2 });
    expect(created).toEqual([]);
  });

  it("en validation, Google vérifie et rien n'est noté", async () => {
    const { payload, created } = fakePayload(base());
    const post = vi.fn(async () => ({}));
    const r = await sendGoogleConversions(payload, { now: new Date(NOW), env: { ...ENV, VERCEL_ENV: "development" }, validateOnly: true, post: post as never });
    expect(r.sent).toBe(2);
    expect(created).toEqual([]);
    expect((post.mock.calls[0] as unknown[])[1]).toHaveProperty("validateOnly", true);
  });
});

describe("le refus de Google, dit précisément", () => {
  it("garde le champ et le motif", () => {
    const body = JSON.stringify({ error: { message: "There was a problem with the request.", details: [{ fieldViolations: [{ field: "events.events[0].destination_references", description: "Resource not found.", reason: "NOT_FOUND" }] }] } });
    const e = dataManagerError(400, body);
    expect(e.status).toBe(400);
    expect(e.message).toBe("Google Ads (conversions) : erreur 400 (events.events[0].destination_references : NOT_FOUND)");
  });
  it("sans détail : le message, ou le corps brut", () => {
    expect(dataManagerError(403, JSON.stringify({ error: { message: "The caller does not have permission" } })).message).toContain("The caller does not have permission");
    expect(dataManagerError(502, "Bad Gateway").message).toContain("Bad Gateway");
  });
});
