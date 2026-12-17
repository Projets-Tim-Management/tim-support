import type { PlatformKey } from "@/modules/ads/lib/platforms";
import { customerId as googleCustomerIdFromEnv, search as googleAdsSearch } from "@/modules/analytics/lib/google-ads";
import { get as openAiAdsGet } from "@/modules/analytics/lib/openai-ads";
import { createChatGptPlatform } from "@/modules/ads/platforms/chatgpt";
import { createGooglePlatform } from "@/modules/ads/platforms/google";
import { META_DEFAULT_VERSION, createMetaPlatform } from "@/modules/ads/platforms/meta";
import { createMockMetaPlatform } from "@/modules/ads/platforms/meta-mock";
import type { AdPlatform } from "@/modules/ads/platforms/types";

/**
 * L'adaptateur d'une régie — le seul endroit qui sait lequel instancier.
 *
 * Meta tourne sur des données SIMULÉES tant que `ADS_META_MOCK=1` : l'app Meta
 * et son jeton ne sont pas encore fournis. Le drapeau est lu à chaque appel, pas
 * figé au chargement : le retirer sur Vercel suffit à basculer.
 */

type Env = Record<string, string | undefined>;

export const isMetaMock = (env: Env = process.env): boolean => env.ADS_META_MOCK === "1";

/** Une régie dont l'adaptateur n'est pas configuré dit POURQUOI, au lieu d'échouer plus loin. */
export class PlatformNotConfigured extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlatformNotConfigured";
  }
}

export function getPlatform(key: PlatformKey | string, env: Env = process.env): AdPlatform {
  if (key === "meta") {
    if (isMetaMock(env)) return createMockMetaPlatform();
    const appId = env.META_APP_ID?.trim();
    const appSecret = env.META_APP_SECRET?.trim();
    if (!appId || !appSecret) {
      throw new PlatformNotConfigured("Meta : META_APP_ID et META_APP_SECRET manquent (ou ADS_META_MOCK=1 pour les données simulées).");
    }
    return createMetaPlatform({
      appId,
      appSecret,
      version: env.META_GRAPH_VERSION?.trim() || META_DEFAULT_VERSION,
      fetch: (url, init) => fetch(url, init),
      now: () => new Date(),
    });
  }
  if (key === "google") {
    if (!env.GOOGLE_ADS_CUSTOMER_ID?.trim() || !env.GSC_SERVICE_ACCOUNT_JSON?.trim()) {
      throw new PlatformNotConfigured("Google Ads : GOOGLE_ADS_CUSTOMER_ID et GSC_SERVICE_ACCOUNT_JSON manquent.");
    }
    return createGooglePlatform({ search: googleAdsSearch, customerId: googleCustomerIdFromEnv });
  }
  if (key === "chatgpt") {
    if (!env.OPENAI_ADS_API_KEY?.trim()) throw new PlatformNotConfigured("ChatGPT Ads : OPENAI_ADS_API_KEY manque (clé d'API annonceur).");
    return createChatGptPlatform({ get: openAiAdsGet });
  }
  throw new PlatformNotConfigured(`Aucun adaptateur pour la régie « ${key} ».`);
}

/**
 * Les régies lues avec un accès posé en variable (compte de service, clé d'API) et non avec un jeton par compte :
 * leur compte se crée tout seul à la synchro, et il n'y a rien à « connecter ».
 */
export const ENV_AUTH_PLATFORMS = ["google", "chatgpt"] as const;
export const isEnvAuthPlatform = (key: string | null | undefined): boolean => (ENV_AUTH_PLATFORMS as readonly string[]).includes(key ?? "");

/** La régie à accès par variable est-elle configurée ici ? */
export function envPlatformConfigured(key: string, env: Env = process.env): boolean {
  if (key === "google") return Boolean(env.GOOGLE_ADS_CUSTOMER_ID?.trim() && env.GSC_SERVICE_ACCOUNT_JSON?.trim());
  if (key === "chatgpt") return Boolean(env.OPENAI_ADS_API_KEY?.trim());
  return false;
}
