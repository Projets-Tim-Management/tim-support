import { describe, expect, it, vi } from "vitest";

import { isAllowedAccount } from "@/modules/ads/lib/allowlist";
import { buildAdsDashboard } from "@/modules/ads/lib/dashboard";
import { regieOfRequest } from "@/modules/ads/lib/regie-requests";
import { countSiteLeads, fromPlatform, type AdParent } from "@/modules/ads/lib/site-leads";
import { syncDecision } from "@/modules/ads/lib/sync";
import { ensureEnvAccounts } from "@/modules/ads/lib/sync-run";
import { envPlatformConfigured, getPlatform, isEnvAuthPlatform, PlatformNotConfigured } from "@/modules/ads/platforms";
import { chatgptObjective, createChatGptPlatform, unixDay } from "@/modules/ads/platforms/chatgpt";
import { createGooglePlatform, googleObjective } from "@/modules/ads/platforms/google";

/** Google Ads et ChatGPT Ads dans Publicité (17/12/2026) : lecture, synchro, rattachement des demandes, écrans. */

const CTX = { externalId: "x", token: "", currency: "EUR", timezone: "Europe/Paris" };
const RANGE = { since: "2026-12-10", until: "2026-12-16" };

describe("adaptateur Google Ads (lecture seule)", () => {
  const search = vi.fn(async (q: string) => {
    if (q.includes("FROM customer")) return [{ customer: { id: "3358412345", descriptiveName: "Tim Management", currencyCode: "EUR", timeZone: "Europe/Paris" } }];
    if (q.includes("segments.date")) {
      return [{ campaign: { id: "236", name: "Search v2" }, segments: { date: "2026-12-15" }, metrics: { costMicros: "35420000", clicks: "6", impressions: "120", conversions: 1.0 } }];
    }
    return [
      { campaign: { id: "236", name: "Search v2", status: "ENABLED", biddingStrategyType: "MAXIMIZE_CONVERSIONS" }, campaignBudget: { amountMicros: "45000000" } },
      { campaign: { id: "237", name: "PMax", status: "PAUSED", biddingStrategyType: "TARGET_SPEND" }, campaignBudget: {} },
    ];
  });
  const p = createGooglePlatform({ search, customerId: () => "3358412345" });

  it("ne sait que lire", () => expect(p.capabilities).toEqual(["lecture"]));

  it("lit le compte, ses campagnes (état, objectif, budget en euros)", async () => {
    expect(await p.listAccounts("")).toEqual([{ externalId: "3358412345", name: "Tim Management", currency: "EUR", timezone: "Europe/Paris" }]);
    expect(await p.listCampaigns(CTX)).toEqual([
      { externalId: "236", name: "Search v2", objective: "leads", status: "active", externalStatus: "ENABLED", dailyBudget: 45 },
      { externalId: "237", name: "PMax", objective: "trafic", status: "en-pause", externalStatus: "PAUSED", dailyBudget: null },
    ]);
  });

  it("chiffres jour par jour au niveau campagne seulement, montants convertis des micros", async () => {
    const [row] = await p.fetchMetrics(CTX, RANGE, "campaign");
    expect(row).toMatchObject({ level: "campaign", externalId: "236", campaignExternalId: "236", day: "2026-12-15", spend: 35.42, clicks: 6, impressions: 120, leads: 1, linkClicks: 6 });
    expect(search.mock.calls.at(-1)?.[0]).toContain("BETWEEN '2026-12-10' AND '2026-12-16'");
    expect(await p.fetchMetrics(CTX, RANGE, "ad")).toEqual([]);
  });

  it("l'objectif se déduit de la stratégie d'enchères", () => {
    expect(googleObjective("TARGET_CPA")).toBe("leads");
    expect(googleObjective("MANUAL_CPC")).toBe("trafic");
    expect(googleObjective("TARGET_IMPRESSION_SHARE")).toBe("notoriete");
    expect(googleObjective(undefined)).toBe("autre");
  });
});

describe("adaptateur ChatGPT Ads (lecture seule)", () => {
  const day = (iso: string) => Math.floor(Date.parse(iso) / 1000);
  const get = vi.fn(async (path: string, params: [string, string][] = []) => {
    const level = params.find(([k]) => k === "aggregation_level")?.[1];
    const gran = params.find(([k]) => k === "time_granularity")?.[1];
    if (path === "ad_account") return { id: "adacct_1", name: "Tim Management", currency_code: "EUR", timezone: "Europe/Paris" };
    if (path === "campaigns") return { data: [{ id: "cmpn_a", name: "Pointage V2", status: "active", objective: "conversions", budget: { daily_spend_limit_micros: 30000000 } }, { id: "cmpn_b", name: "V1", status: "paused", objective: "conversions" }], has_more: false };
    if (path === "ads") return { data: [{ id: "ad_1", name: "Ads 4", status: "active", review_status: "approved", creative: { title: "Vos heures en temps réel" } }, { id: "ad_2", name: "Ads 9", status: "active", review_status: "rejected", creative: {} }], has_more: false };
    if (gran === "none") return { data: [{ ad_id: "ad_1", ad_group_id: "adgrp_1", campaign_id: "cmpn_a" }, { ad_id: "ad_2", campaign_id: "cmpn_a" }] };
    if (level === "ad") return { data: [{ ad_id: "ad_1", ad_name: "Ads 4", campaign_id: "cmpn_a", spend: 12.345, clicks: 9, impressions: 400, conversions: 1, start_time: day("2026-12-14T23:00:00Z") }] };
    return { data: [{ campaign_id: "cmpn_a", campaign_name: "Pointage V2", spend: 30, clicks: 20, impressions: 900, conversions: 2, start_time: day("2026-12-14T23:00:00Z") }] };
  });
  const p = createChatGptPlatform({ get });

  it("lit les campagnes : budget converti des micros, une campagne en pause n'est pas « terminée »", async () => {
    expect(await p.listCampaigns(CTX)).toEqual([
      { externalId: "cmpn_a", name: "Pointage V2", objective: "leads", status: "active", externalStatus: "active", dailyBudget: 30 },
      { externalId: "cmpn_b", name: "V1", objective: "leads", status: "en-pause", externalStatus: "paused", dailyBudget: null },
    ]);
  });

  it("le jour d'une ligne est son début de période, à l'heure de Paris", async () => {
    const [row] = await p.fetchMetrics(CTX, RANGE, "campaign");
    expect(row).toMatchObject({ level: "campaign", externalId: "cmpn_a", day: "2026-12-15", spend: 30, clicks: 20, leads: 2 });
    expect(unixDay(day("2026-12-14T22:59:00Z"))).toBe("2026-12-14");
  });

  it("au niveau annonce, le nom est le TITRE de la carte, rattachée à sa campagne", async () => {
    const [row] = await p.fetchMetrics(CTX, RANGE, "ad");
    expect(row).toMatchObject({ level: "ad", externalId: "ad_1", name: "Vos heures en temps réel", campaignExternalId: "cmpn_a", spend: 12.35 });
    expect(await p.fetchMetrics(CTX, RANGE, "adset")).toEqual([]);
  });

  it("les annonces et leur revue : une refusée le dit", async () => {
    const objs = await p.listObjects!(CTX);
    expect(objs.map((o) => [o.externalId, o.name, o.campaignExternalId, o.adsetExternalId, o.issues.length])).toEqual([
      ["ad_1", "Vos heures en temps réel", "cmpn_a", "adgrp_1", 0],
      ["ad_2", "Ads 9", "cmpn_a", null, 1],
    ]);
  });

  it("objectifs", () => {
    expect(chatgptObjective("conversions")).toBe("leads");
    expect(chatgptObjective("traffic")).toBe("trafic");
    expect(chatgptObjective("x")).toBe("autre");
  });
});

describe("registre, liste d'autorisation, décision de synchro", () => {
  const env = { GOOGLE_ADS_CUSTOMER_ID: "335-841-2345", GSC_SERVICE_ACCOUNT_JSON: "{}", OPENAI_ADS_API_KEY: "k", META_ALLOWED_AD_ACCOUNTS: "act_1" };

  it("Google et ChatGPT : accès par variable, configurés seulement si la variable est là", () => {
    expect(isEnvAuthPlatform("google") && isEnvAuthPlatform("chatgpt") && !isEnvAuthPlatform("meta")).toBe(true);
    expect(envPlatformConfigured("google", env)).toBe(true);
    expect(envPlatformConfigured("chatgpt", {})).toBe(false);
    expect(() => getPlatform("google", {})).toThrow(PlatformNotConfigured);
    expect(getPlatform("chatgpt", env).capabilities).toEqual(["lecture"]);
  });

  it("seul le compte Google de la variable passe ; ChatGPT tant que la clé est posée ; Meta inchangé", () => {
    expect(isAllowedAccount("3358412345", env, "google")).toBe(true);
    expect(isAllowedAccount("999", env, "google")).toBe(false);
    expect(isAllowedAccount("adacct_1", env, "chatgpt")).toBe(true);
    expect(isAllowedAccount("adacct_1", {}, "chatgpt")).toBe(false);
    expect(isAllowedAccount("act_1", env)).toBe(true);
    expect(isAllowedAccount("3358412345", env)).toBe(false);
  });

  it("synchro : Google et ChatGPT ignorent le mode simulé de Meta", () => {
    expect(syncDecision({ platform: "google", externalId: "3358412345", status: "connecte" }, true, env)).toBe("ok");
    expect(syncDecision({ platform: "chatgpt", externalId: "adacct_1", status: "connecte" }, false, {})).toBe("hors-liste");
    expect(syncDecision({ platform: "google", externalId: "3358412345", status: "archive" }, false, env)).toBe("archive");
  });
});

describe("création des comptes Google et ChatGPT au passage de synchro", () => {
  const fakePayload = (existing: string[]) => {
    const created: Record<string, unknown>[] = [];
    return {
      created,
      payload: {
        find: vi.fn(async ({ where }: { where: { platform: { equals: string } } }) => ({ docs: existing.includes(where.platform.equals) ? [{ id: 1 }] : [] })),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => created.push(data)),
        logger: { warn: vi.fn() },
      },
    };
  };
  const platformFor = (key: string) => ({ listAccounts: async () => [{ externalId: key === "google" ? "3358412345" : "adacct_1", name: "Tim Management", currency: "EUR", timezone: "Europe/Paris" }] }) as never;

  it("crée le compte manquant, connecté, d'après ce que dit la régie ; ne recrée pas un compte existant (même archivé)", async () => {
    const { payload, created } = fakePayload(["chatgpt"]);
    const out = await ensureEnvAccounts(payload as never, { GOOGLE_ADS_CUSTOMER_ID: "1", GSC_SERVICE_ACCOUNT_JSON: "{}", OPENAI_ADS_API_KEY: "k" }, platformFor);
    expect(out).toEqual(["Google Ads : Tim Management"]);
    expect(created).toEqual([{ name: "Tim Management", externalId: "3358412345", platform: "google", currency: "EUR", timezone: "Europe/Paris", status: "connecte" }]);
  });

  it("sans variable, rien", async () => {
    const { payload, created } = fakePayload([]);
    expect(await ensureEnvAccounts(payload as never, {}, platformFor)).toEqual([]);
    expect(created).toEqual([]);
  });
});

describe("demandes du site par régie", () => {
  const at = "2026-12-15T09:00:00.000Z";
  it("chaque régie ne lit que ses formulaires", () => {
    const g = { id: 1, utmSource: "google", utmMedium: "cpc" };
    const c = { id: 2, utmSource: "chatgpt", utmMedium: "cpc" };
    const m = { id: 3, utmSource: "ig", utmMedium: "paid_social" };
    expect([g, c, m].map((s) => [fromPlatform(s, "google"), fromPlatform(s, "chatgpt"), fromPlatform(s, "meta")])).toEqual([
      [true, false, false],
      [false, true, false],
      [false, false, true],
    ]);
  });

  it("Google : rattachée à la campagne de `utm_campaign`, sans niveau annonce", () => {
    const rows = countSiteLeads([{ id: 1, createdAt: at, utmSource: "google", utmMedium: "cpc", utmCampaign: "23668902408" }], [], new Map(), new Set(["23668902408"]), "Europe/Paris", "google");
    expect(rows.map((r) => [r.level, r.externalId, r.siteLeads])).toEqual([["campaign", "23668902408", 1]]);
  });

  it("ChatGPT : rattachée à l'annonce de `utm_content`, et par elle à sa campagne", () => {
    const ads = new Map<string, AdParent>([["ad_1", { adsetExternalId: null, campaignExternalId: "cmpn_a" }]]);
    const rows = countSiteLeads([{ id: 1, createdAt: at, utmSource: "chatgpt", utmCampaign: "pointage", utmContent: "ad_1" }], [], ads, new Set(["cmpn_a"]), "Europe/Paris", "chatgpt");
    expect(rows.map((r) => [r.level, r.externalId, r.campaignExternalId])).toEqual([
      ["campaign", "cmpn_a", "cmpn_a"],
      ["ad", "ad_1", "cmpn_a"],
    ]);
  });

  it("ChatGPT : une annonce inconnue et un nom de campagne (« pointage ») ne se rattachent à rien", () => {
    expect(countSiteLeads([{ id: 1, createdAt: at, utmSource: "chatgpt", utmCampaign: "pointage", utmContent: "ad_9" }], [], new Map(), new Set(["cmpn_a"]), "Europe/Paris", "chatgpt")).toEqual([]);
  });
});

describe("tableau de bord : les trois régies", () => {
  const now = new Date("2026-12-16T12:00:00Z");
  const accounts = [
    { id: 1, platform: "meta", status: "connecte" },
    { id: 2, platform: "google", status: "connecte" },
    { id: 3, platform: "chatgpt", status: "connecte" },
  ];
  const campaigns = [
    { id: 10, account: 1, platform: "meta", externalId: "m", status: "active" },
    { id: 11, account: 2, platform: "google", externalId: "g", status: "active" },
    { id: 12, account: 3, platform: "chatgpt", externalId: "c", status: "en-pause" },
  ];
  const metrics = [
    { account: 1, platform: "meta", externalId: "m", day: "2026-12-16", spend: 5, clicks: 10, impressions: 100, siteLeads: 0 },
    { account: 2, platform: "google", externalId: "g", day: "2026-12-16", spend: 40, clicks: 8, impressions: 80, siteLeads: 2 },
    { account: 3, platform: "chatgpt", externalId: "c", day: "2026-12-15", spend: 30, clicks: 25, impressions: 1000, siteLeads: 1 },
  ];

  it("comparatif et dépense par jour, régie par régie", () => {
    const d = buildAdsDashboard({ accounts, campaigns, metrics, now, days: 7 });
    expect(d.totals).toMatchObject({ spend: 75, siteLeads: 3 });
    expect(d.byPlatform.map((p) => [p.platform, p.spend, p.costPerSiteLead, p.activeCampaigns])).toEqual([
      ["google", 40, 20, 1],
      ["chatgpt", 30, 30, 0],
      ["meta", 5, null, 1],
    ]);
    expect(d.dailyByPlatform.find((r) => r.day === "2026-12-16")).toEqual({ day: "2026-12-16", chatgpt: 0, google: 40, meta: 5 });
  });

  it("filtré sur une régie : ses chiffres seuls, le comparatif reste entier", () => {
    const d = buildAdsDashboard({ accounts, campaigns, metrics, now, days: 7, platform: "google" });
    expect(d.totals.spend).toBe(40);
    expect(d.campaigns.map((c) => c.platform)).toEqual(["google"]);
    expect(d.byPlatform).toHaveLength(3);
  });
});

describe("propositions de Thomas et Sarah", () => {
  it("rattachées par l'agent, le canal ou le membre — un seul indice suffit", () => {
    expect(regieOfRequest({ id: 1, proposedBy: "sea-google" })).toBe("google");
    expect(regieOfRequest({ id: 2, channel: "chatgpt" })).toBe("chatgpt");
    expect(regieOfRequest({ id: 3, channel: "tous", member: { key: "sea-chatgpt" } })).toBe("chatgpt");
    expect(regieOfRequest({ id: 4, channel: "meta", proposedBy: "sea-meta" })).toBeNull();
  });
});

describe("compte d'une campagne", () => {
  it("un brouillon ne prend qu'un compte Meta ; une campagne lue chez Google / ChatGPT garde un compte de sa régie (sinon la synchro est refusée)", async () => {
    const { AdCampaigns } = await import("@/modules/ads/collections/AdCampaigns");
    const find = (fields: unknown[]): { filterOptions?: unknown } | undefined => {
      for (const f of fields as { name?: string; type?: string; relationTo?: string; fields?: unknown[]; tabs?: { fields: unknown[] }[] }[]) {
        if (f.name === "account" && f.relationTo === "ad-accounts") return f as { filterOptions?: unknown };
        const inner = f.fields ? find(f.fields) : f.tabs ? find(f.tabs.flatMap((t) => t.fields)) : undefined;
        if (inner) return inner;
      }
    };
    const filter = find(AdCampaigns.fields)?.filterOptions as (a: { data: Record<string, unknown> }) => unknown;
    expect(filter({ data: {} })).toEqual({ platform: { equals: "meta" } });
    expect(filter({ data: { platform: "meta" } })).toEqual({ platform: { equals: "meta" } });
    expect(filter({ data: { platform: "google" } })).toEqual({ platform: { equals: "google" } });
    expect(filter({ data: { platform: "chatgpt" } })).toEqual({ platform: { equals: "chatgpt" } });
  });
});
