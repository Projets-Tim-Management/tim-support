import { sql } from "@payloadcms/db-postgres";
import type { Payload } from "payload";

import { execSql, rowsOf } from "@/core/lib/raw-sql";
import { accessVerdict, accountProblem } from "@/modules/ads/lib/access-verdict";
import { accountContext } from "@/modules/ads/lib/account-access";
import { ctaMeta } from "@/modules/ads/lib/cta";
import { readPlan, type MediaPlan } from "@/modules/ads/lib/media-plan";
import { advance, advanceAdditions, emptyState, publishProblems, type PubCrea, type PubFile, type PubInput, type PubState } from "@/modules/ads/lib/publish/engine";
import type { AccountState } from "@/modules/ads/platforms/types";

/**
 * Publier une campagne chez Meta — la couche qui lit et écrit la base autour du
 * moteur (voir engine.ts). Trois gestes de Charlie, jamais d'un agent (plan :
 * créer une campagne n'est jamais autonome) : Publier (tout EN PAUSE),
 * Activer, Mettre en pause. Le cron ads-publish reprend toutes les 5 minutes une
 * publication qui attend (vidéo en traitement) ; un bail en base empêche deux
 * exécutions simultanées de créer deux fois la même chose.
 */

export class PublishError extends Error {}

const LEASE_MIN = 5;
const STEP_BUDGET_MS = 45_000;

type RawCampaign = {
  id: number;
  name: string;
  brief?: { landingUrl?: string | null; cta?: string | null } | null;
  agentBudget?: { split?: { metaDailyEur?: number | null } | null } | null;
  account?: { id: number; diffusion?: { pageId?: string | null; instagramId?: string | null; pixelId?: string | null; scopes?: string[] | null; found?: { account?: AccountState | null } | null } | null } | number | null;
  publicationStatus?: string | null;
  publication?: PubState | null;
};

/** Le dernier plan de diffusion proposé pour la campagne (une décision bloquée n'en est pas un). */
async function latestPlan(payload: Payload, campaign: number): Promise<MediaPlan | null> {
  const r = await payload.find({
    collection: "ad-decisions",
    where: { and: [{ campaign: { equals: campaign } }, { kind: { equals: "audience" } }, { status: { not_equals: "bloquee" } }] },
    sort: "-createdAt",
    limit: 10,
    depth: 0,
    overrideAccess: true,
  });
  const d = (r.docs as unknown as { after?: Record<string, unknown> | null }[]).find((x) => x.after && typeof x.after.objectif === "string");
  return d ? readPlan(d.after as Record<string, unknown>) : null;
}

export async function loadInput(payload: Payload, id: number | string): Promise<{ input: PubInput; campaign: RawCampaign }> {
  const campaign = (await payload.findByID({ collection: "ad-campaigns", id, depth: 1, overrideAccess: true }).catch(() => null)) as RawCampaign | null;
  if (!campaign) throw new PublishError("Campagne introuvable.");
  const account = typeof campaign.account === "object" && campaign.account ? campaign.account : null;
  const diff = account?.diffusion ?? {};
  const [plan, settings, creas] = await Promise.all([
    latestPlan(payload, campaign.id),
    payload.findGlobal({ slug: "ads-settings", overrideAccess: true }) as Promise<{ enabled?: boolean | null }>,
    payload.find({ collection: "ad-creatives", where: { and: [{ campaign: { equals: campaign.id } }, { status: { equals: "validee" } }] }, pagination: false, depth: 0, overrideAccess: true }),
  ]);
  const verdict = account ? accessVerdict(diff.scopes ?? [], { pageId: diff.pageId, account: diff.found?.account }) : null;
  const first = (copy: { kind: string; text: string; status: string }[] | null | undefined, kind: string) => (copy ?? []).find((t) => t.kind === kind && t.status === "ok")?.text ?? null;
  const pubCreas: PubCrea[] = (creas.docs as unknown as { id: number; angle: string; cta?: string | null; copy?: { kind: string; text: string; status: string }[] | null; files?: PubFile[] | null }[])
    .filter((c) => (c.files ?? []).length > 0)
    .map((c) => ({
      id: c.id,
      angle: c.angle,
      cta: ctaMeta(c.cta ?? campaign.brief?.cta),
      body: first(c.copy, "principal"),
      title: first(c.copy, "titre"),
      description: first(c.copy, "description"),
      files: (c.files ?? []).map((f) => ({ format: f.format, kind: f.kind, url: f.url, filename: f.filename ?? null })),
    }));
  return {
    campaign,
    input: {
      campaign: { id: campaign.id, name: campaign.name, landingUrl: campaign.brief?.landingUrl ?? null },
      account: {
        pageId: diff.pageId ?? null,
        instagramId: diff.instagramId ?? null,
        pixelId: diff.pixelId ?? null,
        canPublish: Boolean(verdict?.canPublish),
        problems: account ? (verdict?.problems ?? []) : ["Aucun compte publicitaire choisi pour la campagne (onglet « Chez la régie »)."],
      },
      plan,
      metaDailyEur: campaign.agentBudget?.split?.metaDailyEur ?? null,
      creas: pubCreas,
      enabled: settings.enabled !== false,
    },
  };
}

/** Prend la main sur la publication (bail de quelques minutes) ; faux si une autre exécution l'a déjà. */
async function claim(payload: Payload, id: number): Promise<boolean> {
  const rows = rowsOf(
    await execSql(
      payload,
      sql`UPDATE "ad_campaigns" SET "publication_lease_until" = now() + make_interval(mins => ${LEASE_MIN})
          WHERE "id" = ${id} AND ("publication_lease_until" IS NULL OR "publication_lease_until" < now()) RETURNING "id"`,
    ),
  );
  return rows.length > 0;
}

const release = (payload: Payload, id: number) => execSql(payload, sql`UPDATE "ad_campaigns" SET "publication_lease_until" = NULL WHERE "id" = ${id}`);

async function write(payload: Payload, id: number, state: PubState, extra: Record<string, unknown> = {}) {
  await payload.update({ collection: "ad-campaigns", id, data: { publication: state, publicationStatus: state.status, ...extra } as never, overrideAccess: true });
}

const OBJECTIVE_OF: Record<string, string> = { prospects: "leads", trafic: "trafic", notoriete: "notoriete", interaction: "autre" };

type Account = Awaited<ReturnType<typeof accountContext>>;

/** Une passe du moteur, sous bail : avance, enregistre, et dit où l'on en est. Le compte, s'il vient d'être lu, n'est pas relu. */
async function run(payload: Payload, campaign: RawCampaign, input: PubInput, state: PubState, account?: Account): Promise<PubState> {
  const id = campaign.id;
  if (!(await claim(payload, id))) return state;
  try {
    const { ctx, platform } = account ?? (await accountContext(payload, accountIdOf(campaign)));
    const saved = await advance(state, input, { platform, acc: ctx, now: () => new Date(), deadline: Date.now() + STEP_BUDGET_MS }, (s) => write(payload, id, s));
    const done = saved.status === "en-pause";
    await write(
      payload,
      id,
      saved,
      done && saved.campaignId ? { externalId: saved.campaignId, status: "en-pause", objective: OBJECTIVE_OF[saved.plan?.objectif ?? ""] ?? "autre" } : {},
    );
    return saved;
  } catch (e) {
    const failed: PubState = { ...state, ...(await current(payload, id)), status: "echec", error: (e as Error).message };
    failed.history = [...(failed.history ?? []), { at: new Date().toISOString(), line: `Échec : ${(e as Error).message}` }];
    await write(payload, id, failed);
    payload.logger.warn(`[publicité] publication de la campagne ${id} : ${(e as Error).message}`);
    return failed;
  } finally {
    await release(payload, id);
  }
}

/**
 * L'état du compte, relu chez Meta juste avant de publier ou d'activer : un compte
 * fermé (56 jours sans dépense) accepte encore campagne et ensembles, puis refuse
 * les créas d'une erreur de droits illisible. On le dit avant de rien créer.
 */
async function assertAccountCanRun(payload: Payload, campaign: RawCampaign): Promise<Account> {
  const account = await accountContext(payload, accountIdOf(campaign));
  const state = await account.platform.accountState?.(account.ctx);
  if (state && !state.ok) throw new PublishError(accountProblem(state));
  return account;
}

/** Le compte de la campagne déjà lue (relation à plat ou peuplée). */
function accountIdOf(c: RawCampaign): number {
  const id = typeof c.account === "object" && c.account ? c.account.id : c.account;
  if (!id) throw new PublishError("Aucun compte publicitaire choisi pour la campagne.");
  return id;
}

/** L'état tel qu'il est en base (les identifiants obtenus avant une erreur y sont déjà). */
async function current(payload: Payload, id: number): Promise<PubState | null> {
  const c = (await payload.findByID({ collection: "ad-campaigns", id, depth: 0, overrideAccess: true })) as RawCampaign;
  return c.publication ?? null;
}

/** « Publier chez Meta » (ou « Reprendre » après un échec) : vérifie tout, puis lance la première passe. */
export async function startPublication(payload: Payload, id: number | string, who: string): Promise<PubState> {
  const { input, campaign } = await loadInput(payload, id);
  const prior = campaign.publication ?? null;
  if (prior && (prior.status === "en-pause" || prior.status === "active")) throw new PublishError("Déjà publiée chez Meta.");
  if (prior?.status === "en-cours") throw new PublishError("Publication déjà en cours.");
  const problems = publishProblems(input);
  if (problems.length) throw new PublishError(problems.join(" "));
  const account = await assertAccountCanRun(payload, campaign);
  // Une reprise garde les identifiants déjà obtenus — et le plan d'origine : on ne change pas de plan au milieu.
  const state: PubState = prior ? { ...prior, status: "en-cours", error: null } : emptyState(input);
  state.history = [...state.history, { at: new Date().toISOString(), line: `${prior ? "Reprise" : "Publication"} demandée par ${who}.` }];
  await write(payload, campaign.id, state);
  return run(payload, campaign, { ...input, creas: prior ? input.creas.filter((c) => prior.creas.map(String).includes(String(c.id))) : input.creas }, state, account);
}

/** Le cron : chaque publication en cours avance d'une passe. */
export async function tickPublications(payload: Payload): Promise<{ checked: number; done: number }> {
  const r = await payload.find({ collection: "ad-campaigns", where: { publicationStatus: { equals: "en-cours" } }, pagination: false, depth: 0, overrideAccess: true });
  let done = 0;
  for (const c of r.docs as unknown as RawCampaign[]) {
    if (!c.publication) continue;
    const { input } = await loadInput(payload, c.id);
    const kept = { ...input, creas: input.creas.filter((x) => c.publication!.creas.map(String).includes(String(x.id))) };
    const s = await run(payload, c, kept, c.publication);
    if (s.status === "en-pause") done++;
  }
  return { checked: r.docs.length, done };
}

/**
 * Les créas validées d'une campagne EN DIFFUSION qui n'y sont pas encore
 * (renouvellement, §9 nonies étape 5 — décision du 29/10/2026 : la validation de
 * Charlie suffit, la publication suit seule). Toutes les 5 minutes, par le cron
 * ads-publish, sous le même bail que la publication. Seules les créas nées
 * APRÈS la publication sont concernées ; une créa sans fichier, sans texte
 * principal ou sans titre attend.
 */
export async function tickAdditions(payload: Payload): Promise<{ checked: number; placed: number }> {
  const settings = (await payload.findGlobal({ slug: "ads-settings", overrideAccess: true })) as { enabled?: boolean | null };
  if (settings.enabled === false) return { checked: 0, placed: 0 };
  const r = await payload.find({ collection: "ad-campaigns", where: { publicationStatus: { equals: "active" } }, pagination: false, depth: 0, overrideAccess: true });
  let checked = 0;
  let placed = 0;
  for (const c of r.docs as unknown as RawCampaign[]) {
    const s = c.publication;
    if (!s || s.status !== "active") continue;
    // Seulement les créas NÉES après la publication : une créa validée avant, et jamais publiée, ne part pas d'elle-même.
    const born = await payload.find({
      collection: "ad-creatives",
      where: { and: [{ campaign: { equals: c.id } }, { status: { equals: "validee" } }, { createdAt: { greater_than: s.publishedAt ?? s.activatedAt ?? new Date().toISOString() } }] },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      select: { id: true } as never,
    });
    if (!born.docs.length) continue;
    const ids = new Set((born.docs as { id: number }[]).map((d) => String(d.id)));
    const { input, campaign } = await loadInput(payload, c.id);
    const fresh = input.creas.filter((x) => ids.has(String(x.id)) && !s.creas.map(String).includes(String(x.id)) && x.body && x.title);
    if (!fresh.length) continue;
    checked++;
    if (!(await claim(payload, c.id))) continue;
    try {
      const account = await assertAccountCanRun(payload, campaign);
      const out = await advanceAdditions(s, fresh, input, { platform: account.platform, acc: account.ctx, now: () => new Date(), deadline: Date.now() + STEP_BUDGET_MS }, (st) => write(payload, c.id, st));
      await write(payload, c.id, out.state);
      for (const id of out.placed) await payload.update({ collection: "ad-creatives", id, data: { status: "en-ligne" } as never, overrideAccess: true }).catch(() => null);
      placed += out.placed.length;
    } catch (e) {
      // La campagne reste en diffusion : l'échec se note au journal de la publication, et la minute suivante réessaie.
      const now = new Date().toISOString();
      const latest = (await current(payload, c.id)) ?? s;
      await write(payload, c.id, { ...latest, history: [...latest.history, { at: now, line: `Ajout de créas en échec : ${(e as Error).message}` }] });
      payload.logger.warn(`[publicité] ajout de créas à la campagne ${c.id} : ${(e as Error).message}`);
    } finally {
      await release(payload, c.id);
    }
  }
  return { checked, placed };
}

/** « Activer » : publicités, ensembles puis campagne passent actifs ; les créas « En ligne ». */
export async function activatePublication(payload: Payload, id: number | string, who: string): Promise<PubState> {
  const c = (await payload.findByID({ collection: "ad-campaigns", id, depth: 0, overrideAccess: true })) as RawCampaign;
  const s = c.publication;
  if (!s || s.status !== "en-pause" || !s.campaignId) throw new PublishError("Rien à activer : publiez d'abord la campagne (elle naît en pause).");
  const settings = (await payload.findGlobal({ slug: "ads-settings", overrideAccess: true })) as { enabled?: boolean | null };
  if (settings.enabled === false) throw new PublishError("L'interrupteur général de la publicité est coupé.");
  const { ctx, platform } = await assertAccountCanRun(payload, c);
  if (!platform.setStatus) throw new PublishError(`${platform.label} : l'activation n'est pas branchée.`);
  if (!s.activatedAt) {
    for (const ad of Object.values(s.ads)) await platform.setStatus(ctx, { level: "ad", externalId: ad }, "active");
    for (const set of s.adsets) await platform.setStatus(ctx, { level: "adset", externalId: set }, "active");
  }
  await platform.setStatus(ctx, { level: "campaign", externalId: s.campaignId }, "active");
  const now = new Date().toISOString();
  const next: PubState = { ...s, status: "active", activatedAt: s.activatedAt ?? now, history: [...s.history, { at: now, line: `Activée par ${who} : la diffusion démarre.` }] };
  await write(payload, c.id, next, { status: "active" });
  for (const creaId of s.creas) await payload.update({ collection: "ad-creatives", id: creaId, data: { status: "en-ligne" } as never, overrideAccess: true }).catch(() => null);
  return next;
}

/** « Mettre en pause » : la campagne s'arrête chez Meta (ensembles et pubs gardent leur état). */
export async function pausePublication(payload: Payload, id: number | string, who: string): Promise<PubState> {
  const c = (await payload.findByID({ collection: "ad-campaigns", id, depth: 0, overrideAccess: true })) as RawCampaign;
  const s = c.publication;
  if (!s || s.status !== "active" || !s.campaignId) throw new PublishError("La campagne n'est pas en diffusion.");
  const { ctx, platform } = await accountContext(payload, accountIdOf(c));
  if (!platform.setStatus) throw new PublishError(`${platform.label} : la mise en pause n'est pas branchée.`);
  await platform.setStatus(ctx, { level: "campaign", externalId: s.campaignId }, "pause");
  const now = new Date().toISOString();
  const next: PubState = { ...s, status: "en-pause", history: [...s.history, { at: now, line: `Mise en pause par ${who}.` }] };
  await write(payload, c.id, next, { status: "en-pause" });
  return next;
}

/** Les aperçus Meta de chaque publicité : fil d'actualité, et Stories pour une créa qui a son 9:16. */
export async function publicationPreviews(payload: Payload, id: number | string): Promise<{ key: string; label: string; html: string }[]> {
  const c = (await payload.findByID({ collection: "ad-campaigns", id, depth: 0, overrideAccess: true })) as RawCampaign;
  const s = c.publication;
  if (!s?.campaignId) throw new PublishError("Pas encore publiée.");
  const { ctx, platform } = await accountContext(payload, accountIdOf(c));
  if (!platform.adPreview) return [];
  const preview = platform.adPreview.bind(platform);
  // Un aperçu par créa et par nature (le premier ensemble suffit : la créa est la même dans tous), demandés en parallèle.
  const asks = Object.entries(s.ads)
    .filter(([key]) => key.endsWith(":0"))
    .flatMap(([key, adId]) => {
      const [creaId, kind] = key.split(":");
      return (
        [
          ["MOBILE_FEED_STANDARD", "Fil Facebook"],
          ["INSTAGRAM_STORY", "Story Instagram"],
        ] as const
      ).map(async ([format, label]) => ({ key: `${key}:${format}`, label: `C${creaId} ${kind === "video" ? "vidéo" : "image"} — ${label}`, html: await preview(ctx, adId, format).catch(() => "") }));
    });
  const out = (await Promise.all(asks)).filter((x) => x.html);
  // Les aperçus ont été vus : le suivi de lancement le constate (pas de bouton « j'ai vu » à cocher).
  if (out.length && !s.previewsSeenAt) await write(payload, c.id, { ...s, previewsSeenAt: new Date().toISOString() });
  return out;
}

export { publishProblems };
