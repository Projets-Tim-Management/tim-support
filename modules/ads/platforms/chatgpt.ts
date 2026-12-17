import type { AdPlatform, CampaignSnapshot, CampaignStatus, MetricRow, ObjectSnapshot, Objective } from "@/modules/ads/platforms/types";

/**
 * ChatGPT Ads dans la synchro Publicité (17/12/2026) — LECTURE SEULE.
 *
 * Même accès que Sarah (modules/analytics/lib/openai-ads.ts) : la clé d'API annonceur `OPENAI_ADS_API_KEY`, qui
 * n'ouvre qu'UN compte. Ce module ne fait que des GET : OpenAI ne documente pas de clé « lecture seule ». Pas de
 * jeton par compte : le compte se crée tout seul à la synchro (voir sync-run, ensureEnvAccounts).
 *
 * Chiffres jour par jour (`time_granularity=daily`) aux niveaux CAMPAGNE et ANNONCE : chaque formulaire venu de
 * ChatGPT porte l'identifiant de l'annonce (`utm_content=ad_…`), on sait donc quelle annonce amène quelles demandes.
 * Le jour d'une ligne est son début de période, en heure du compte (Paris).
 *
 * Le nom d'une annonce chez OpenAI (« Ads 4 ») ne dit rien : on garde à sa place le TITRE de sa carte (« Vos heures
 * en temps réel »), ce que voit l'utilisateur de ChatGPT. L'image ne se lit pas par l'API.
 *
 * `get` est injecté (testable) ; en vrai, c'est le GET de openai-ads.ts.
 */

type Json = Record<string, unknown>;
export type OpenAiGet = (path: string, params?: [string, string][]) => Promise<Json>;

const STATUS: Record<string, CampaignStatus> = {
  active: "active",
  paused: "en-pause",
};

export function chatgptObjective(o: unknown): Objective {
  const v = String(o ?? "");
  if (/conversion|lead/.test(v)) return "leads";
  if (/click|traffic/.test(v)) return "trafic";
  if (/awareness|reach|impression/.test(v)) return "notoriete";
  return "autre";
}

/** Le jour (AAAA-MM-JJ) d'un instant Unix, dans le fuseau du compte. */
export function unixDay(seconds: unknown, timeZone = "Europe/Paris"): string {
  const at = new Date((Number(seconds) || 0) * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

export function createChatGptPlatform(deps: { get: OpenAiGet }): AdPlatform {
  return {
    key: "chatgpt",
    label: "ChatGPT Ads",
    capabilities: ["lecture"],
    async connect() {
      throw new Error("ChatGPT Ads : pas de connexion OAuth, la clé d'API annonceur suffit (OPENAI_ADS_API_KEY).");
    },
    async listAccounts() {
      const a = await deps.get("ad_account");
      return [
        {
          externalId: String(a.id ?? ""),
          name: String(a.name ?? a.account_name ?? "ChatGPT Ads"),
          currency: String(a.currency_code ?? "EUR"),
          timezone: String(a.timezone ?? "Europe/Paris"),
        },
      ];
    },
    async listCampaigns() {
      const out: CampaignSnapshot[] = [];
      let after: string | null = null;
      // Pages de 100, au plus 10 : un compte TIM en a quelques-unes.
      for (let page = 0; page < 10; page++) {
        const j = await deps.get("campaigns", [["limit", "100"], ...(after ? [["after", after] as [string, string]] : [])]);
        for (const c of (j.data as Json[] | undefined) ?? []) {
          const status = String(c.status ?? "");
          const budget = (c.budget as { daily_spend_limit_micros?: number } | undefined)?.daily_spend_limit_micros;
          out.push({
            externalId: String(c.id ?? ""),
            name: String(c.name ?? "—"),
            objective: chatgptObjective(c.objective),
            status: STATUS[status] ?? "terminee",
            externalStatus: status,
            dailyBudget: budget != null ? Math.round(budget / 10_000) / 100 : null,
          });
        }
        if (!j.has_more || !j.last_id) break;
        after = String(j.last_id);
      }
      return out.filter((c) => c.externalId);
    },
    async listObjects() {
      const [ads, parents] = await Promise.all([listAds(deps.get), adCampaigns(deps.get)]);
      return ads
        .filter((a) => parents.has(a.id))
        .map((a): ObjectSnapshot => ({
          level: "ad",
          externalId: a.id,
          name: a.title,
          campaignExternalId: parents.get(a.id)!.campaign,
          adsetExternalId: parents.get(a.id)!.adGroup,
          status: a.status,
          effectiveStatus: a.review,
          dailyBudget: null,
          issues: a.review === "rejected" ? ["Annonce refusée par la revue d'OpenAI."] : [],
        }));
    },
    async fetchMetrics(acc, range, level) {
      if (level === "adset") return [];
      const byAd = level === "ad";
      const [j, ads] = await Promise.all([
        deps.get("ad_account/insights", [
          ["aggregation_level", byAd ? "ad" : "campaign"],
          [
            "time_ranges[]",
            JSON.stringify({
              type: "date_range",
              since: range.since,
              until: range.until,
            }),
          ],
          ["time_granularity", "daily"],
          ["limit", "500"],
          ...[...(byAd ? ["ad_id", "ad_name"] : []), "campaign_id", "campaign_name", "spend", "impressions", "clicks", "conversions"].map(
            (f): [string, string] => ["fields[]", f],
          ),
        ]),
        byAd ? listAds(deps.get) : Promise.resolve([]),
      ]);
      const titles = new Map(ads.map((a) => [a.id, a.title]));
      return ((j.data as Json[] | undefined) ?? []).map((r): MetricRow => {
        const campaign = String(r.campaign_id ?? "");
        const id = byAd ? String(r.ad_id ?? "") : campaign;
        const clicks = Number(r.clicks) || 0;
        return {
          level: byAd ? "ad" : "campaign",
          externalId: id,
          name: byAd ? (titles.get(id) ?? String(r.ad_name ?? "—")) : String(r.campaign_name ?? "—"),
          campaignExternalId: campaign,
          day: unixDay(r.start_time, acc.timezone || "Europe/Paris"),
          spend: Math.round((Number(r.spend) || 0) * 100) / 100,
          impressions: Number(r.impressions) || 0,
          clicks,
          // Les conversions que compte le pixel ChatGPT : déclarées par la régie, comme les leads de Meta.
          leads: Math.round(Number(r.conversions) || 0),
          reach: 0,
          linkClicks: clicks,
          landingViews: 0,
        };
      });
    },
  };
}

type Ad = { id: string; title: string; status: string; review: string };

/** Les annonces du compte, avec le titre de leur carte. */
async function listAds(get: OpenAiGet): Promise<Ad[]> {
  const out: Ad[] = [];
  let after: string | null = null;
  for (let page = 0; page < 10; page++) {
    const j = await get("ads", [["limit", "100"], ...(after ? [["after", after] as [string, string]] : [])]);
    for (const a of (j.data as Json[] | undefined) ?? []) {
      const creative = (a.creative ?? {}) as { title?: string };
      out.push({
        id: String(a.id ?? ""),
        title: creative.title?.trim() || String(a.name ?? "—"),
        status: String(a.status ?? ""),
        review: String(a.review_status ?? ""),
      });
    }
    if (!j.has_more || !j.last_id) break;
    after = String(j.last_id);
  }
  return out.filter((a) => a.id);
}

/**
 * La campagne (et le groupe) de chaque annonce : la liste des annonces ne la donne pas, les chiffres si. Sur un an,
 * d'un seul tenant : une annonce qui n'a jamais été vue n'a rien à rattacher.
 */
async function adCampaigns(get: OpenAiGet): Promise<Map<string, { campaign: string; adGroup: string | null }>> {
  const day = (t: number) => new Date(t).toISOString().slice(0, 10);
  const now = Date.now();
  const j = await get("ad_account/insights", [
    ["aggregation_level", "ad"],
    [
      "time_ranges[]",
      JSON.stringify({
        type: "date_range",
        since: day(now - 365 * 86_400_000),
        until: day(now),
      }),
    ],
    ["time_granularity", "none"],
    ["limit", "500"],
    ...["ad_id", "ad_group_id", "campaign_id"].map((f): [string, string] => ["fields[]", f]),
  ]);
  return new Map(
    ((j.data as Json[] | undefined) ?? [])
      .filter((r) => r.ad_id && r.campaign_id)
      .map((r) => [
        String(r.ad_id),
        {
          campaign: String(r.campaign_id),
          adGroup: r.ad_group_id ? String(r.ad_group_id) : null,
        },
      ]),
  );
}
