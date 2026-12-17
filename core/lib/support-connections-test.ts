import type { Payload } from "payload";

import { reportApiFailure, reportApiSuccess } from "@/core/lib/api-health";
import { accessTokenFor } from "@/modules/marketing/lib/calendar";
import { pingBing } from "@/modules/analytics/lib/seo-bing";
import { pingGa4 } from "@/modules/analytics/lib/seo-ga4";
import { pingGoogleAds } from "@/modules/analytics/lib/google-ads";
import { pingOpenAiAds } from "@/modules/analytics/lib/openai-ads";
import { pingOpenAiConversions } from "@/modules/ads/lib/openai-conversions";
import { pingGemini, pingOpenAi, pingPerplexity } from "@/modules/ai-team/lib/ai-engines";
import { pingGsc } from "@/modules/analytics/lib/seo-gsc";
import { pingPageSpeed } from "@/modules/analytics/lib/seo-pagespeed";

import { isConfigured, isSimulated, SUPPORT_CONNECTIONS, type SupportConnection } from "./support-connections";

/**
 * « Tester » une connexion du support : un vrai appel, le plus léger possible,
 * qui prouve que la clé posée sur Vercel marche — ou dit pourquoi elle ne
 * marche pas (401, quota, injoignable), en clair, avant que quelqu'un ne le
 * découvre sur une fiche client.
 *
 * Rien n'est écrit chez eux, jamais. Chaque test a un délai court : un écran
 * qui attend trente secondes sur un test, c'est un écran qu'on n'utilise plus.
 */
export type TestResult = { ok: boolean; message: string; at: string };

const TIMEOUT_MS = 8000;

const withTimeout = (ms: number) => {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, done: () => clearTimeout(t) };
};

/** Une réponse HTTP en une phrase : 401 → « clé refusée », 429 → « quota ». */
const explain = (res: Response): string =>
  res.status === 401 || res.status === 403
    ? `Clé refusée (${res.status}) : elle est invalide, expirée, ou sans le droit demandé.`
    : res.status === 429
      ? "Quota atteint (429) : trop de requêtes, réessayez plus tard."
      : `Réponse ${res.status} ${res.statusText}`.trim();

const failure = (e: unknown): string =>
  e instanceof Error && e.name === "AbortError" ? `Aucune réponse en ${TIMEOUT_MS / 1000} s.` : `Injoignable : ${(e as Error).message}`;

async function testPennylane(): Promise<Omit<TestResult, "at">> {
  const base = process.env.PENNYLANE_API_BASE || "https://app.pennylane.com/api/external/v2";
  const t = withTimeout(TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/customers?limit=1`, {
      headers: { Authorization: `Bearer ${process.env.PENNYLANE_API_TOKEN}`, Accept: "application/json" },
      signal: t.signal,
    });
    if (!res.ok) return { ok: false, message: explain(res) };
    const data = (await res.json()) as { items?: unknown[] };
    return { ok: true, message: `Réponse OK — ${Array.isArray(data.items) ? "des clients sont lisibles" : "le jeton est accepté"}.` };
  } catch (e) {
    return { ok: false, message: failure(e) };
  } finally {
    t.done();
  }
}

async function testBrevo(): Promise<Omit<TestResult, "at">> {
  const t = withTimeout(TIMEOUT_MS);
  try {
    const res = await fetch("https://api.brevo.com/v3/account", {
      headers: { "api-key": process.env.BREVO_API_KEY ?? "", accept: "application/json" },
      signal: t.signal,
    });
    if (!res.ok) return { ok: false, message: explain(res) };
    const data = (await res.json()) as { email?: string; companyName?: string };
    return { ok: true, message: `Compte « ${data.companyName ?? data.email ?? "?"} » reconnu.` };
  } catch (e) {
    return { ok: false, message: failure(e) };
  } finally {
    t.done();
  }
}

async function testInsee(): Promise<Omit<TestResult, "at">> {
  const base = process.env.INSEE_API_BASE || "https://api.insee.fr/api-sirene/3.11";
  const header = process.env.INSEE_API_KEY_HEADER || "X-INSEE-Api-Key-Integration";
  const t = withTimeout(TIMEOUT_MS);
  try {
    const q = encodeURIComponent('denominationUniteLegale:"TIM MANAGEMENT" AND etablissementSiege:true');
    const res = await fetch(`${base}/siret?q=${q}&nombre=1`, {
      headers: { [header]: process.env.INSEE_API_KEY ?? "", Accept: "application/json" },
      signal: t.signal,
    });
    // 404 = « aucun établissement » : la clé a été acceptée, c'est ce qu'on teste.
    if (res.status === 404) return { ok: true, message: "Clé acceptée (recherche sans résultat, ce qui est normal ici)." };
    if (!res.ok) return { ok: false, message: explain(res) };
    return { ok: true, message: "Clé acceptée, la recherche répond." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  } finally {
    t.done();
  }
}

/**
 * Google : pas d'appel « nu » possible, tout passe par une connexion OAuth
 * d'un partenaire. On rafraîchit donc chaque agenda connecté — exactement ce
 * que fait le cron du matin — et on compte ceux qui répondent.
 */
async function testGoogle(payload: Payload): Promise<Omit<TestResult, "at">> {
  const connections = (
    await payload.find({ collection: "calendar-connections", limit: 100, depth: 0, overrideAccess: true })
  ).docs as { id: number | string; provider: string; accountEmail?: string | null }[];
  const google = connections.filter((c) => c.provider === "google");
  if (google.length === 0) return { ok: true, message: "Identifiants posés ; aucun agenda Google connecté à tester pour l'instant." };
  const dead: string[] = [];
  for (const c of google) {
    const token = await accessTokenFor(payload, c as never);
    if (!token) dead.push(c.accountEmail ?? `connexion ${c.id}`);
  }
  return dead.length
    ? { ok: false, message: `${google.length - dead.length}/${google.length} agenda(s) répondent — à reconnecter : ${dead.join(", ")}.` }
    : { ok: true, message: `${google.length} agenda(s) Google répondent.` };
}

async function testAnthropic(): Promise<Omit<TestResult, "at">> {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const { AI_MODEL } = await import("./ai-assistant");
  try {
    const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 });
    const r = await client.messages.create({ model: AI_MODEL, max_tokens: 16, messages: [{ role: "user", content: "Réponds « ok »." }] });
    return { ok: true, message: `Claude répond (${AI_MODEL}, ${r.usage.input_tokens + r.usage.output_tokens} tokens).` };
  } catch (e) {
    const status = (e as { status?: number }).status;
    return { ok: false, message: status === 401 ? "Clé refusée (401) : invalide ou révoquée." : status === 429 ? "Quota ou plafond atteint (429)." : failure(e) };
  }
}

/**
 * Meta : un jeton d'APPLICATION (client_credentials) prouve que l'identifiant et
 * le secret de l'app sont bons, sans dépendre d'aucun compte connecté. L'état des
 * comptes eux-mêmes se lit sur leur fiche (synchro, échéance du jeton).
 */
async function testMeta(payload: Payload): Promise<Omit<TestResult, "at">> {
  const accounts = await payload.count({ collection: "ad-accounts", where: { and: [{ platform: { equals: "meta" } }, { status: { equals: "connecte" } }] }, overrideAccess: true }).catch(() => null);
  const suffix = accounts ? ` ${accounts.totalDocs} compte(s) publicitaire(s) connecté(s).` : "";
  if (isSimulated(SUPPORT_CONNECTIONS.find((c) => c.key === "meta")!)) {
    return { ok: true, message: `Données SIMULÉES (ADS_META_MOCK=1) : aucune requête envoyée à Meta.${suffix}` };
  }
  const { META_DEFAULT_VERSION } = await import("@/modules/ads/platforms/meta");
  const version = process.env.META_GRAPH_VERSION?.trim() || META_DEFAULT_VERSION;
  const url = new URL(`https://graph.facebook.com/${version}/oauth/access_token`);
  url.searchParams.set("client_id", process.env.META_APP_ID ?? "");
  url.searchParams.set("client_secret", process.env.META_APP_SECRET ?? "");
  url.searchParams.set("grant_type", "client_credentials");
  const t = withTimeout(TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: t.signal });
    const data = (await res.json().catch(() => ({}))) as { access_token?: string; error?: { message?: string } };
    if (!res.ok || !data.access_token) return { ok: false, message: data.error?.message ? `Meta refuse : ${data.error.message}` : explain(res) };
    const { allowedAccounts } = await import("@/modules/ads/lib/allowlist");
    return { ok: true, message: `L'app Meta est reconnue (API Graph ${version}). Comptes autorisés : ${[...allowedAccounts()].join(", ")}.${suffix}` };
  } catch (e) {
    return { ok: false, message: failure(e) };
  } finally {
    t.done();
  }
}

/** Les trois sources SEO : leur `ping` fait un vrai appel minimal et dit ce qu'il a lu. */
/**
 * Les connecteurs de lecture (analyses, équipe IA) : chacun a son « ping », la
 * lecture la plus légère. Une limite de temps les borne tous — PageSpeed
 * audite vraiment une page, il a donc plus de temps que les autres.
 */
const PINGS = {
  "search-console": { ping: pingGsc, timeoutMs: 15_000 },
  pagespeed: { ping: pingPageSpeed, timeoutMs: 60_000 },
  "bing-webmaster": { ping: pingBing, timeoutMs: 15_000 },
  "ga4-data": { ping: pingGa4, timeoutMs: 15_000 },
  "google-ads": { ping: pingGoogleAds, timeoutMs: 15_000 },
  "openai-ads": { ping: pingOpenAiAds, timeoutMs: 15_000 },
  "openai-ads-conversions": { ping: () => pingOpenAiConversions(), timeoutMs: 15_000 },
  openai: { ping: pingOpenAi, timeoutMs: 30_000 },
  perplexity: { ping: pingPerplexity, timeoutMs: 30_000 },
  gemini: { ping: pingGemini, timeoutMs: 30_000 },
} satisfies Partial<Record<SupportConnection["key"], { ping: () => Promise<string>; timeoutMs: number }>>;

/**
 * Un ping, borné. Le message dit ce qui s'est passé : pas de réponse à temps,
 * service injoignable (réseau), ou la réponse du service — déjà mise en une
 * phrase par le connecteur (« accès refusé… », « quota dépassé »).
 */
async function testPing({ ping, timeoutMs }: { ping: () => Promise<string>; timeoutMs: number }): Promise<Omit<TestResult, "at">> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("délai dépassé"), { name: "TimeoutError" })), timeoutMs);
  });
  try {
    return { ok: true, message: await Promise.race([ping(), late]) };
  } catch (e) {
    const err = e as Error;
    const message =
      err.name === "TimeoutError" || err.name === "AbortError" ? `Aucune réponse en ${Math.round(timeoutMs / 1000)} s.` : err.name === "TypeError" ? `Injoignable : ${err.message}` : err.message;
    return { ok: false, message };
  } finally {
    clearTimeout(timer);
  }
}

export async function testConnection(key: SupportConnection["key"], payload: Payload): Promise<TestResult> {
  const def = SUPPORT_CONNECTIONS.find((c) => c.key === key);
  const at = new Date().toISOString();
  if (!def) return { ok: false, message: "Connexion inconnue.", at };
  if (!isConfigured(def)) {
    const missing = def.env.filter((v) => v.required && !process.env[v.name]?.trim()).map((v) => v.name);
    return { ok: false, message: `Variable(s) manquante(s) : ${missing.join(", ")}.`, at };
  }
  const r =
    key === "pennylane"
      ? await testPennylane()
      : key === "brevo"
        ? await testBrevo()
        : key === "insee"
          ? await testInsee()
          : key === "google"
            ? await testGoogle(payload)
            : key === "meta"
              ? await testMeta(payload)
              : key in PINGS
                ? await testPing(PINGS[key as keyof typeof PINGS])
                : await testAnthropic();
  // Le test rapporte aussi son sort : une panne connue se ferme, une nouvelle s'ouvre (core/lib/api-health.ts).
  if (r.ok) await reportApiSuccess(key, payload);
  else await reportApiFailure(key, new Error(r.message), payload);
  return { ...r, at };
}
