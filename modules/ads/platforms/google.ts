import type { AdPlatform, CampaignSnapshot, CampaignStatus, MetricRow, Objective } from "@/modules/ads/platforms/types";

/**
 * Google Ads dans la synchro Publicité (17/12/2026) — LECTURE SEULE.
 *
 * Même accès que Thomas (modules/analytics/lib/google-ads.ts) : le compte de service du support, « Lecture seule »
 * dans le compte Google Ads, et `GOOGLE_ADS_CUSTOMER_ID`. Pas de jeton par compte : `connect` n'existe pas ici, le
 * compte se crée tout seul à la synchro (voir sync-run, ensureEnvAccounts).
 *
 * Chiffres au niveau CAMPAGNE seulement : une annonce du Réseau de recherche n'a pas de visuel à comparer, et chaque
 * niveau de plus coûte des opérations sur le quota « Explorer » (2 880 par jour).
 *
 * `search` est injecté (testable) ; en vrai, c'est la requête GAQL de google-ads.ts.
 */

type Row = Record<string, Record<string, unknown> | undefined>;
export type GaqlSearch = (query: string) => Promise<Row[]>;

const micros = (v: unknown) => Math.round((Number(v) || 0) / 10_000) / 100;
const STATUS: Record<string, CampaignStatus> = {
  ENABLED: "active",
  PAUSED: "en-pause",
  REMOVED: "terminee",
};

/** La stratégie d'enchères dit ce que la campagne cherche : des conversions (leads) ou des clics (trafic). */
export function googleObjective(bidding: unknown): Objective {
  const b = String(bidding ?? "");
  if (/CONVERSION|CPA|ROAS/.test(b)) return "leads";
  // TARGET_SPEND : le nom d'API de « Maximiser les clics ».
  if (/CLICK|CPC|TARGET_SPEND/.test(b)) return "trafic";
  if (/IMPRESSION|CPM|CPV/.test(b)) return "notoriete";
  return "autre";
}

/** Un identifiant de compte Google, sans tirets : « 123-456-7890 » → « 1234567890 ». */
export const googleCustomerId = (raw: string | null | undefined) => (raw ?? "").replace(/\D/g, "");

export function createGooglePlatform(deps: { search: GaqlSearch; customerId: () => string }): AdPlatform {
  return {
    key: "google",
    label: "Google Ads",
    capabilities: ["lecture"],
    async connect() {
      throw new Error("Google Ads : pas de connexion OAuth, le compte de service du support suffit (GOOGLE_ADS_CUSTOMER_ID).");
    },
    async listAccounts() {
      const r = await deps.search("SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone FROM customer LIMIT 1");
      const c = (r[0]?.customer ?? {}) as {
        id?: string;
        descriptiveName?: string;
        currencyCode?: string;
        timeZone?: string;
      };
      return [
        {
          externalId: googleCustomerId(c.id ?? deps.customerId()),
          name: c.descriptiveName || "Google Ads",
          currency: c.currencyCode || "EUR",
          timezone: c.timeZone || "Europe/Paris",
        },
      ];
    },
    async listCampaigns() {
      const rows = await deps.search(
        "SELECT campaign.id, campaign.name, campaign.status, campaign.bidding_strategy_type, campaign_budget.amount_micros FROM campaign WHERE campaign.status != 'REMOVED'",
      );
      return rows
        .map((r): CampaignSnapshot => ({
          externalId: String(r.campaign?.id ?? ""),
          name: String(r.campaign?.name ?? "—"),
          objective: googleObjective(r.campaign?.biddingStrategyType),
          status: STATUS[String(r.campaign?.status)] ?? "terminee",
          externalStatus: String(r.campaign?.status ?? ""),
          dailyBudget: r.campaignBudget?.amountMicros != null ? micros(r.campaignBudget.amountMicros) : null,
        }))
        .filter((c) => c.externalId);
    },
    async fetchMetrics(_acc, range, level) {
      if (level !== "campaign") return [];
      const rows = await deps.search(
        `SELECT campaign.id, campaign.name, segments.date, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions FROM campaign WHERE segments.date BETWEEN '${range.since}' AND '${range.until}'`,
      );
      return rows.map((r): MetricRow => {
        const id = String(r.campaign?.id ?? "");
        const clicks = Number(r.metrics?.clicks) || 0;
        return {
          level: "campaign",
          externalId: id,
          name: String(r.campaign?.name ?? "—"),
          campaignExternalId: id,
          day: String(r.segments?.date ?? ""),
          spend: micros(r.metrics?.costMicros),
          impressions: Number(r.metrics?.impressions) || 0,
          clicks,
          // Les conversions que Google compte (balise, import) : déclarées par la régie, comme les leads de Meta.
          leads: Math.round(Number(r.metrics?.conversions) || 0),
          reach: 0,
          // Sur le Réseau de recherche, un clic mène au site.
          linkClicks: clicks,
          landingViews: 0,
        };
      });
    },
  };
}
