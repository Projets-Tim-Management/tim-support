import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import {
  buildOpenAiEvent,
  eventsBody,
  fictiveEvent,
  openAiConvConfig,
  openAiConvEnabled,
  openAiConvError,
  opprefOf,
  pingOpenAiConversions,
  sendOpenAiConversions,
  serverSendLine,
  validateFictive,
  type OpenAiSubmissionIn,
  type Post,
} from "@/modules/ads/lib/openai-conversions";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.parse("2026-12-20T10:00:00Z");
const START = Date.parse("2026-12-18T09:00:00+01:00");
const iso = (t: number) => new Date(t).toISOString();
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
// Valeurs d'essai, aucune vraie clé.
const ENV = { OPENAI_ADS_CONVERSIONS_API_KEY: "cle-d-essai", OPENAI_ADS_PIXEL_ID: "PIXEL-ESSAI", OPENAI_ADS_CONVERSIONS_START: "2026-12-18T09:00:00+01:00", VERCEL_ENV: "production" };
const OAICLID = `gAAAAA${"x".repeat(114)}`;
const sub = (over: Partial<OpenAiSubmissionIn> = {}): OpenAiSubmissionIn => ({
  submissionId: "uuid-1",
  createdAt: iso(NOW - 2 * HOUR),
  adsConsent: true,
  email: " Jean@Exemple.FR ",
  oaiclid: OAICLID,
  sourcePageUrl: "https://tim-management.co/demo?oaiclid=abc",
  ...over,
});

describe("la configuration", () => {
  it("demande les trois variables, et une date de début lisible avec son fuseau", () => {
    expect(openAiConvConfig(ENV)).toEqual({ apiKey: "cle-d-essai", pixelId: "PIXEL-ESSAI", startAt: START });
    for (const k of ["OPENAI_ADS_CONVERSIONS_API_KEY", "OPENAI_ADS_PIXEL_ID", "OPENAI_ADS_CONVERSIONS_START"]) expect(openAiConvConfig({ ...ENV, [k]: "" })).toBeNull();
    expect(openAiConvConfig({ ...ENV, OPENAI_ADS_CONVERSIONS_START: "demain" })).toBeNull();
    expect(openAiConvConfig({ ...ENV, OPENAI_ADS_CONVERSIONS_START: "2026-12-18" })).toBeNull();
    expect(openAiConvConfig({ ...ENV, OPENAI_ADS_CONVERSIONS_START: "2026-12-18T09:00:00" })).toBeNull();
    expect(openAiConvConfig({ ...ENV, OPENAI_ADS_CONVERSIONS_START: "2026-12-18T08:00:00Z" })?.startAt).toBe(START);
  });
  it("n'envoie qu'en production", () => {
    expect(openAiConvEnabled(ENV)).toBe(true);
    expect(openAiConvEnabled({ ...ENV, VERCEL_ENV: "preview" })).toBe(false);
    expect(openAiConvEnabled({ ...ENV, VERCEL_ENV: undefined })).toBe(false);
  });
});

describe("l'événement d'une demande", () => {
  it("lead_created, l'identifiant du pixel, l'e-mail haché, la référence de clic telle quelle", () => {
    expect(buildOpenAiEvent(sub(), START, NOW)).toEqual({
      id: "uuid-1",
      type: "lead_created",
      timestamp_ms: NOW - 2 * HOUR,
      action_source: "web",
      source_url: "https://tim-management.co/demo?oaiclid=abc",
      data: { type: "customer_action" },
      oppref: OAICLID,
      user: { emails_sha256: [sha("jean@exemple.fr")] },
    });
  });
  it("ne contient rien d'autre : ni nom, ni téléphone, ni message, ni IP, ni navigateur", () => {
    const withExtras = { ...sub(), nom: "Dupont", phone: "0612345678", message: "Bonjour", ip: "1.2.3.4", userAgent: "Mozilla" } as OpenAiSubmissionIn;
    const json = JSON.stringify(buildOpenAiEvent(withExtras, START, NOW));
    for (const v of ["Dupont", "0612345678", "Bonjour", "1.2.3.4", "Mozilla", "jean@exemple.fr"]) expect(json).not.toContain(v);
  });
  it("rien sans l'accord « Publicité », et ce n'est pas définitif", () => {
    expect(buildOpenAiEvent(sub({ adsConsent: false }), START, NOW)).toEqual({ skip: expect.stringContaining("accord"), final: false });
    expect(buildOpenAiEvent(sub({ adsConsent: null }), START, NOW)).toMatchObject({ final: false });
  });
  it("rien avant la date de début (doublons avec le pixel), et ce n'est pas définitif", () => {
    expect(buildOpenAiEvent(sub({ createdAt: iso(START - 1000) }), START, NOW)).toMatchObject({ skip: expect.stringContaining("début"), final: false });
  });
  it("plus de 7 jours : écartée pour de bon", () => {
    expect(buildOpenAiEvent(sub({ createdAt: iso(NOW - 8 * DAY) }), NOW - 30 * DAY, NOW)).toMatchObject({ skip: expect.stringContaining("7 jours"), final: true });
  });
  it("sans URL de la page : écartée pour de bon (obligatoire pour un événement web)", () => {
    expect(buildOpenAiEvent(sub({ sourcePageUrl: null }), START, NOW)).toMatchObject({ skip: expect.stringContaining("URL"), final: true });
    expect(buildOpenAiEvent(sub({ sourcePageUrl: "/demo" }), START, NOW)).toMatchObject({ final: true });
  });
  it("sans e-mail valide mais avec un clic ChatGPT : part sans `user`", () => {
    for (const email of [null, "", "pas-un-mail"]) {
      const e = buildOpenAiEvent(sub({ email }), START, NOW);
      expect(e).toMatchObject({ oppref: OAICLID });
      expect(e).not.toHaveProperty("user");
    }
  });
  it("sans clic ChatGPT mais avec l'e-mail : part sans `oppref` (OpenAI recommande de tout envoyer)", () => {
    const e = buildOpenAiEvent(sub({ oaiclid: null }), START, NOW);
    expect(e).toMatchObject({ user: { emails_sha256: [sha("jean@exemple.fr")] } });
    expect(e).not.toHaveProperty("oppref");
  });
  it("ni e-mail valide ni clic : écartée pour de bon", () => {
    expect(buildOpenAiEvent(sub({ email: null, oaiclid: null }), START, NOW)).toMatchObject({ skip: expect.stringContaining("reconnaître"), final: true });
  });
  it("la référence de clic : ni l'aperçu d'annonce, ni une valeur peut-être coupée à 500 caractères", () => {
    expect(opprefOf("preview_mock")).toBeNull();
    expect(opprefOf("a".repeat(500))).toBeNull();
    expect(opprefOf("a".repeat(499))).toBe("a".repeat(499));
    expect(opprefOf("  ")).toBeNull();
    expect(buildOpenAiEvent(sub({ oaiclid: "preview_mock" }), START, NOW)).not.toHaveProperty("oppref");
  });
  it("le corps : validate_only à la racine seulement pour l'essai", () => {
    expect(eventsBody([])).toEqual({ events: [] });
    expect(eventsBody([], true)).toEqual({ validate_only: true, events: [] });
  });
});

describe("l'essai : une demande fictive", () => {
  it("jamais un vrai prospect, en validate_only, et la clé n'apparaît pas dans le message", async () => {
    expect(fictiveEvent(NOW)).toMatchObject({ id: `tim-essai-${NOW}`, user: { emails_sha256: [sha("essai@exemple.fr")] } });
    const post = vi.fn<Post>(async () => {});
    const { body } = await validateFictive(ENV, post);
    expect(body.validate_only).toBe(true);
    expect(body.events).toHaveLength(1);
    expect(post.mock.calls[0][0]).toMatchObject({ pixelId: "PIXEL-ESSAI" });
    expect(await pingOpenAiConversions(ENV, post)).not.toContain("cle-d-essai");
    await expect(validateFictive({}, post)).rejects.toThrow(/il manque une variable/);
  });
  it("une erreur d'OpenAI dit sa raison, avec son code", () => {
    const e = openAiConvError(400, JSON.stringify({ error: { message: "invalid source_url" } }));
    expect(e.message).toBe("ChatGPT Ads (conversions) : erreur 400 (invalid source_url)");
    expect(e.status).toBe(400);
    // La forme réelle d'un refus (essai validate_only du 17/12/2026) : la raison précise est dans `errors`.
    const real = openAiConvError(400, JSON.stringify({ error: { message: "Invalid event at events[0]. See errors for details.", code: "invalid_event", errors: [{ message: "Missing required field for web events: events[0].source_url.", code: "source_url_required_for_web" }] } }));
    expect(real.message).toBe("ChatGPT Ads (conversions) : erreur 400 (Missing required field for web events: events[0].source_url.)");
  });
});

describe("le passage", () => {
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
  const row = (id: number, over: Record<string, unknown> = {}) => ({ id, submissionId: `uuid-${id}`, createdAt: iso(NOW - 2 * HOUR), adsConsent: true, oaiclid: null, sourcePageUrl: "https://tim-management.co/demo", answers: { email: `p${id}@exemple.fr` }, ...over });
  const now = new Date(NOW);

  it("hors production, sans variable ou avant la date de début : rien ne part, rien n'est lu", async () => {
    const post = vi.fn<Post>(async () => {});
    for (const env of [{ ...ENV, VERCEL_ENV: "preview" }, { ...ENV, OPENAI_ADS_CONVERSIONS_API_KEY: "" }, { ...ENV, OPENAI_ADS_CONVERSIONS_START: "2026-12-25T09:00:00+01:00" }]) {
      const { payload } = fakePayload({ "form-submissions": [row(1)] });
      expect(await sendOpenAiConversions(payload, { now, env, post })).toMatchObject({ active: false, sent: 0 });
    }
    expect(post).not.toHaveBeenCalled();
  });

  it("envoie ce qui est dû en un lot, note les envois et les écarts définitifs, pas le reste", async () => {
    const post = vi.fn<Post>(async () => {});
    const { payload, created } = fakePayload({
      "form-submissions": [
        row(1, { oaiclid: OAICLID }),
        row(2),
        row(3, { adsConsent: null }), // pas d'accord : ni envoyée ni notée
        row(4, { createdAt: iso(START - HOUR) }), // avant le début : ni envoyée ni notée
        row(5, { sourcePageUrl: null }), // pas d'URL : notée « non envoyé »
        row(6, { createdAt: iso(START + HOUR), answers: {} }), // ni e-mail ni clic, et de toute façon pas encore 7 jours : notée
      ],
      "openai-ads-conversions": [],
    });
    const r = await sendOpenAiConversions(payload, { now, env: ENV, post });
    expect(r).toMatchObject({ active: true, sent: 2, skipped: 2, failed: 0 });
    expect(post).toHaveBeenCalledTimes(1);
    const body = post.mock.calls[0][1] as { events: { id: string; oppref?: string }[]; validate_only?: boolean };
    expect(body.validate_only).toBeUndefined();
    expect(body.events.map((e) => e.id)).toEqual(["uuid-1", "uuid-2"]);
    expect(body.events[0].oppref).toBe(OAICLID);
    expect(created.map((c) => [c.submission, c.status])).toEqual([
      [5, "ignore"],
      [6, "ignore"],
      [1, "envoye"],
      [2, "envoye"],
    ]);
    expect(created.find((c) => c.submission === 1)).toMatchObject({ eventId: "uuid-1", withOppref: true });
  });

  it("une demande déjà notée ne repart pas", async () => {
    const post = vi.fn<Post>(async () => {});
    const { payload, created } = fakePayload({ "form-submissions": [row(1), row(2)], "openai-ads-conversions": [{ submission: 1 }, { submission: { id: 2 } }] });
    expect(await sendOpenAiConversions(payload, { now, env: ENV, post })).toMatchObject({ sent: 0 });
    expect(post).not.toHaveBeenCalled();
    expect(created).toEqual([]);
  });

  it("plus de 7 jours sans être partie : notée une fois, jamais envoyée", async () => {
    const post = vi.fn<Post>(async () => {});
    const env = { ...ENV, OPENAI_ADS_CONVERSIONS_START: "2026-12-01T09:00:00+01:00" };
    const { payload, created } = fakePayload({ "form-submissions": [row(1, { createdAt: iso(NOW - 9 * DAY) })] });
    expect(await sendOpenAiConversions(payload, { now, env, post })).toMatchObject({ sent: 0, skipped: 1 });
    expect(post).not.toHaveBeenCalled();
    expect(created).toMatchObject([{ submission: 1, status: "ignore", detail: expect.stringContaining("7 jours") }]);
  });

  it("un lot refusé est repris un par un ; la demande refusée n'est pas notée", async () => {
    const post = vi.fn<Post>(async (_cfg, body) => {
      const ids = (body as { events: { id: string }[] }).events.map((e) => e.id);
      if (ids.includes("uuid-2")) throw openAiConvError(400, "invalid event");
    });
    const { payload, created } = fakePayload({ "form-submissions": [row(1), row(2), row(3)] });
    const r = await sendOpenAiConversions(payload, { now, env: ENV, post });
    expect(r).toMatchObject({ sent: 2, failed: 1 });
    expect(post).toHaveBeenCalledTimes(4);
    expect(created.map((c) => c.submission)).toEqual([1, 3]);
  });

  it("panne ou clé refusée : rien n'est noté, tout repart au passage suivant", async () => {
    for (const status of [401, 403, 429, 500]) {
      const post = vi.fn<Post>(async () => {
        throw openAiConvError(status, "non");
      });
      const { payload, created } = fakePayload({ "form-submissions": [row(1), row(2)] });
      expect(await sendOpenAiConversions(payload, { now, env: ENV, post })).toMatchObject({ sent: 0, failed: 2 });
      expect(post).toHaveBeenCalledTimes(1);
      expect(created).toEqual([]);
    }
  });
});

describe("ce que Sarah en sait", () => {
  it("pixel seul, envoi prévu, ou envoi actif", () => {
    expect(serverSendLine({ ...ENV, VERCEL_ENV: "preview" }, NOW)).toContain("pas encore actif");
    expect(serverSendLine({ ...ENV, OPENAI_ADS_CONVERSIONS_START: "" }, NOW)).toContain("pas encore actif");
    expect(serverSendLine(ENV, START - DAY)).toContain("à partir du 18/12/2026");
    expect(serverSendLine(ENV, NOW)).toContain("Depuis le 18/12/2026");
  });
});
