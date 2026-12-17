import type { AdminViewServerProps, Where } from "payload";

import { DefaultTemplate } from "@payloadcms/next/templates";
import { Gutter } from "@payloadcms/ui";
import Link from "next/link";

import { hasAdminRole } from "@/core/access";
import { pendingProposals, type AgentProposal } from "@/modules/ads/agent/overview";
import { ACTION_KINDS } from "@/modules/ads/lib/actions";
import { stageOf, type CardStage } from "@/modules/ads/lib/card-stage";
import { missingFiles, type CreativeFile } from "@/modules/ads/lib/creative-files";
import { REFUSAL_REASONS } from "@/modules/ads/lib/creative-options";
import { ctaLabel } from "@/modules/ads/lib/cta";
import { expectedFiles } from "@/modules/ads/lib/design-brief/prompt";
import { testLabel, toneLabel, type TestDimension } from "@/modules/ads/lib/dimensions";
import type { FormatKey } from "@/modules/ads/lib/meta-specs";
import { countRegieRequests, loadRegieRequests, REGIE_AGENT, type RegieRequest } from "@/modules/ads/lib/regie-requests";

import { ActionProposals, type ProposedAction } from "./ActionProposals";
import { CreativeCard, type Attachment, type CardCreative } from "./CreativeCard";
import { NotebookProposals, type ProposedInstruction, type ProposedLearning } from "./NotebookProposals";
import { RegieTabs } from "./PlatformTabs";

/**
 * Publicité › À valider (/admin/publicite/a-valider).
 *
 * L'écran qu'on ouvre chaque matin (plan, §8) : les créas à décider, une carte
 * chacune — ses textes, son brief Claude Design (le prompt à copier, les
 * fichiers à joindre) et l'import des fichiers finis ; puis, dans l'onglet
 * « Validées », ce qui est prêt à partir, à télécharger par créa ou par campagne.
 *
 * En tête de l'onglet « À valider » : les consignes nées des refus et les
 * apprentissages à étendre, que l'agent ne lira qu'une fois confirmés.
 */

const BASE = "/admin/publicite/a-valider";
/** « Validées » grossit sans fin : on n'en montre que les plus récentes (les ZIP par campagne, eux, prennent tout). */
const VALIDATED_LIMIT = 60;

type Raw = {
  id: number | string;
  angle: string;
  requestedAngle?: string | null;
  hook?: string | null;
  tone?: string | null;
  cta?: string | null;
  status?: string | null;
  tests?: { dimension: TestDimension; value: string }[] | null;
  campaign?: { id: number | string; name: string } | number | null;
  copy?: { kind: string; text: string; status: string; reason?: string | null; chars?: number | null }[] | null;
  brief?: {
    kind?: string | null;
    formats?: string[] | null;
    durationSec?: number | null;
    rationale?: string | null;
    prompt?: string | null;
    rushes?: ({ id: number; title?: string | null; original?: { url?: string | null; filename?: string | null } | null } | number)[] | null;
  } | null;
  files?: CreativeFile[] | null;
  facts?: ({ statement: string; source: string } | number)[] | null;
  generation?: { costEur?: number | null } | null;
  decidedAt?: string | null;
  refusalReason?: string | null;
};

type Named = { id: number | string; name: string } | number | null | undefined;
const named = (v: Named) => (typeof v === "object" && v ? { id: v.id, name: v.name } : null);

const toInstruction = (r: { id: number | string; text: string; refusalReason?: string | null; campaign?: Named; sourceCreative?: { angle?: string | null } | number | null }): ProposedInstruction => ({
  id: r.id,
  text: r.text,
  refusal: r.refusalReason ?? null,
  creativeAngle: typeof r.sourceCreative === "object" && r.sourceCreative ? (r.sourceCreative.angle ?? null) : null,
  campaign: named(r.campaign),
});

const toLearning = (r: { id: number | string; statement: string; confidence?: string | null; campaign?: Named }): ProposedLearning => ({
  id: r.id,
  statement: r.statement,
  confidence: r.confidence ?? null,
  campaign: named(r.campaign),
});

/**
 * Le plan de l'agent pour une campagne, en trois lignes : ce qu'on publiera, à
 * qui, pour combien. L'analyse complète (positionnement, bilan) est repliée :
 * on la lit si on veut comprendre, pas pour agir.
 */
function ProposalCard({ p }: { p: AgentProposal }) {
  return (
    <section className="ads-plan">
      <div className="ads-plan__rows">
        <div>
          <span>Diffusion</span>
          <strong>{p.audience ?? "pas encore de plan"}</strong>
        </div>
        <div>
          <span>Budget</span>
          <strong>{p.repartition ?? "pas encore de répartition"}</strong>
        </div>
      </div>
      {(p.positionnement || p.bilan) && (
        <details className="ads-plan__more">
          <summary>Lire l&apos;analyse de l&apos;agent</summary>
          {p.positionnement && (
            <p>
              <b>Positionnement.</b> {p.positionnement}
            </p>
          )}
          {p.bilan && <p className="ads-plan__bilan">{p.bilan}</p>}
          <Link href={`/admin/equipe-ia?membre=chef-sea&campagne=${p.campagne.id}`} prefetch={false}>
            Voir le passage complet dans Équipe IA →
          </Link>
        </details>
      )}
    </section>
  );
}

const STAGE_ORDER: Record<CardStage, number> = { valider: 0, importer: 1, creer: 2, "sans-brief": 3, validee: 4, refusee: 5 };

const toCard = (r: Raw): CardCreative => ({
  id: r.id,
  angle: r.angle,
  requestedAngle: r.requestedAngle ?? null,
  hook: r.hook ?? null,
  tone: r.tone ?? "vous",
  toneLabel: toneLabel(r.tone),
  testLabels: (r.tests ?? []).map((t) => `${testLabel(t.dimension)} (${t.value})`),
  cta: ctaLabel(r.cta) ?? "En savoir plus",
  status: r.status ?? "brouillon",
  campaign: typeof r.campaign === "object" && r.campaign ? { id: r.campaign.id, name: r.campaign.name } : null,
  texts: (r.copy ?? []).map((t) => ({ kind: t.kind, text: t.text, status: t.status, reason: t.reason ?? null, chars: t.chars ?? [...t.text].length })),
  brief: r.brief?.prompt
    ? {
        kind: r.brief.kind ?? "video",
        formats: r.brief.formats ?? [],
        durationSec: r.brief.durationSec ?? null,
        rationale: r.brief.rationale ?? null,
        prompt: r.brief.prompt,
        rushes: (r.brief.rushes ?? [])
          .filter((x): x is Exclude<typeof x, number> => typeof x === "object" && x !== null)
          .map((x) => ({ name: x.title ?? `Rush ${x.id}`, url: x.original?.url ?? null, filename: x.original?.filename ?? null })),
      }
    : null,
  files: (r.files ?? []).map((f) => ({ format: f.format, kind: f.kind, url: f.url, filename: f.filename ?? null, warnings: Array.isArray(f.warnings) ? f.warnings : [] })),
  expected: r.brief?.prompt ? expectedFiles(r.id, { kind: (r.brief.kind ?? "video") as "video", formats: (r.brief.formats ?? []) as FormatKey[] }) : [],
  missing: r.brief?.prompt ? missingFiles(r) : [],
  facts: (r.facts ?? []).filter((f): f is { statement: string; source: string } => typeof f === "object" && f !== null),
  costEur: r.generation?.costEur ?? null,
  decidedAt: r.decidedAt ?? null,
  refusal: REFUSAL_REASONS.find((x) => x.value === r.refusalReason)?.label ?? null,
});

const REGIE_NAMES: Record<string, string> = { meta: "Meta Ads", google: "Google Ads", chatgpt: "ChatGPT Ads" };
const regieHref = (r: string) => (r === "meta" ? BASE : `${BASE}?regie=${r}`);
const REGIE_HREFS = { meta: regieHref("meta"), google: regieHref("google"), chatgpt: regieHref("chatgpt") };
const dateFr = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" }) : "");

/**
 * Onglets Google Ads et ChatGPT Ads (17/12/2026) : rien à valider DANS le support — leurs agents ne publient rien —,
 * mais les propositions de Thomas et Sarah attendent une décision de la direction, prise dans la console de la régie.
 */
function RegieRequests({ regie, requests }: { regie: "google" | "chatgpt"; requests: RegieRequest[] }) {
  const who = REGIE_AGENT[regie].name;
  if (!requests.length) {
    return (
      <p className="ads-queue__empty">
        Rien à décider sur {REGIE_NAMES[regie]} : aucune proposition ouverte de {who}. {REGIE_NAMES[regie]} se pilote dans sa console ; {who} lit le compte et
        propose, la direction décide dans{" "}
        <Link href="/admin/mes-taches" prefetch={false}>
          Mes tâches
        </Link>
        .
      </p>
    );
  }
  return (
    <section className="ads-regie-reqs">
      <p className="ads-dash__sub">
        {requests.length} proposition{requests.length > 1 ? "s" : ""} de {who}. Elles se font dans la console {REGIE_NAMES[regie]}, puis se ferment dans{" "}
        <Link href="/admin/mes-taches" prefetch={false}>
          Mes tâches
        </Link>
        .
      </p>
      {requests.map((r) => (
        <article key={String(r.id)} className="ads-regie-req">
          <header className="ads-regie-req__head">
            <span className={`ads-regie-req__kind ads-regie-req__kind--${r.kind}`}>{r.kind === "question" ? "Question" : "À faire"}</span>
            <h3>{r.title}</h3>
            <span className="ads-regie-req__meta">
              {r.by}
              {r.createdAt ? ` · ${dateFr(r.createdAt)}` : ""}
            </span>
          </header>
          {r.why && <p className="ads-regie-req__why">{r.why}</p>}
          <Link href="/admin/mes-taches" prefetch={false} className="ads-regie-req__link">
            Traiter dans Mes tâches →
          </Link>
        </article>
      ))}
    </section>
  );
}

export default async function ValidationQueueView(view: AdminViewServerProps) {
  const { initPageResult, params, searchParams } = view;
  const { req } = initPageResult;
  const { payload, user } = req;
  const sp = (await searchParams) ?? {};
  const tab = sp.vue === "validees" ? "validees" : "a-valider";
  const campaignFilter = typeof sp.campagne === "string" && sp.campagne ? sp.campagne : null;
  const regie = sp.regie === "google" || sp.regie === "chatgpt" ? sp.regie : "meta";

  let body: React.ReactNode = <p className="an-empty">Cet écran est réservé aux administrateurs.</p>;
  if (hasAdminRole(user) && regie !== "meta") {
    const [requests, regieCounts, metaCount] = await Promise.all([
      loadRegieRequests(payload, regie),
      countRegieRequests(payload),
      payload.count({ collection: "ad-creatives", where: { status: { equals: "a-valider" } }, overrideAccess: true }),
    ]);
    body = (
      <>
        <RegieTabs active={regie} withAll={false} hrefs={REGIE_HREFS} counts={{ meta: metaCount.totalDocs, ...regieCounts }} />
        <RegieRequests regie={regie} requests={requests} />
      </>
    );
  } else if (hasAdminRole(user)) {
    const status = tab === "validees" ? "validee" : "a-valider";
    const where: Where = { and: [{ status: { equals: status } }, ...(campaignFilter ? [{ campaign: { equals: campaignFilter } }] : [])] };
    const [list, counts, campaigns, proposedInstructions, proposedLearnings, proposals, kit, actions, regieCounts] = await Promise.all([
      // Profondeur 1 : campagne, faits et rushes du brief — tout ce que la carte lit.
      tab === "validees"
        ? payload.find({ collection: "ad-creatives", where, sort: "-decidedAt", limit: VALIDATED_LIMIT, depth: 1, overrideAccess: true })
        : payload.find({ collection: "ad-creatives", where, sort: "createdAt", pagination: false, depth: 1, overrideAccess: true }),
      Promise.all(["a-valider", "validee"].map((s) => payload.count({ collection: "ad-creatives", where: { status: { equals: s } }, overrideAccess: true }))),
      // Les créas ne se font que pour Meta : le filtre ne propose que ses campagnes (pas celles lues chez Google, ChatGPT).
      payload.find({ collection: "ad-campaigns", where: { platform: { equals: "meta" } }, pagination: false, depth: 0, overrideAccess: true, select: { name: true } as never }),
      payload.find({ collection: "ad-instructions", where: { status: { equals: "proposee" } }, sort: "createdAt", pagination: false, depth: 1, overrideAccess: true }),
      payload.find({ collection: "ad-learnings", where: { status: { equals: "global-propose" } }, sort: "createdAt", pagination: false, depth: 1, overrideAccess: true }),
      tab === "a-valider" ? pendingProposals(payload, campaignFilter) : Promise.resolve([]),
      // Les logos du kit : à joindre à chaque brief, avec les rushes.
      payload.findGlobal({ slug: "ads-brand-kit", depth: 1, overrideAccess: true }) as unknown as Promise<Record<string, { url?: string | null; filename?: string | null } | number | null>>,
      // Les actions de l'agent sur les campagnes en ligne (phase 2) qui attendent Charlie.
      tab === "a-valider"
        ? payload.find({
            collection: "ad-decisions",
            where: { and: [{ kind: { in: [...ACTION_KINDS] } }, { status: { equals: "proposee" } }, ...(campaignFilter ? [{ campaign: { equals: campaignFilter } }] : [])] },
            sort: "createdAt",
            pagination: false,
            depth: 1,
            overrideAccess: true,
          })
        : Promise.resolve({ docs: [] }),
      countRegieRequests(payload).catch(() => ({ google: 0, chatgpt: 0 })),
    ]);
    const proposedActions: ProposedAction[] = (actions.docs as unknown as { id: number; campaign?: { name?: string } | number; after?: { summary?: string } | null; rationale: string; guardrail?: string | null; createdAt: string }[]).map((d) => ({
      id: d.id,
      campaign: typeof d.campaign === "object" && d.campaign ? (d.campaign.name ?? "") : "",
      summary: d.after?.summary ?? "Action",
      rationale: d.rationale,
      why: d.guardrail ?? null,
      createdAt: d.createdAt,
    }));
    const logos: Attachment[] = (["logoOnLight", "logoOnDark", "logoSymbol"] as const)
      .map((k) => kit[k])
      .filter((m): m is { url?: string | null; filename?: string | null } => typeof m === "object" && m !== null && Boolean(m.url))
      .map((m) => ({ name: m.filename ?? "Logo", url: m.url ?? null, filename: m.filename ?? null }));
    const cards = (list.docs as unknown as Raw[]).map(toCard);
    const href = (t: string, c: string | null) => `${BASE}?vue=${t}${c ? `&campagne=${c}` : ""}`;
    const byCampaign = new Map<string, CardCreative[]>();
    for (const c of cards) {
      const k = String(c.campaign?.id ?? "");
      if (!byCampaign.has(k)) byCampaign.set(k, []);
      byCampaign.get(k)!.push(c);
    }

    body = (
      <>
        <RegieTabs active="meta" withAll={false} hrefs={REGIE_HREFS} counts={{ meta: counts[0].totalDocs, ...regieCounts }} />
        {tab === "a-valider" && <ActionProposals actions={proposedActions} />}
        {tab === "a-valider" && (
          <NotebookProposals instructions={(proposedInstructions.docs as never[]).map(toInstruction)} learnings={(proposedLearnings.docs as never[]).map(toLearning)} />
        )}
        <div className="ads-dash__filters">
          <nav className="an-filters" aria-label="File">
            <Link href={href("a-valider", campaignFilter)} prefetch={false} className={`an-filter${tab === "a-valider" ? " an-filter--on" : ""}`}>
              À valider ({counts[0].totalDocs})
            </Link>
            <Link href={href("validees", campaignFilter)} prefetch={false} className={`an-filter${tab === "validees" ? " an-filter--on" : ""}`}>
              Validées ({counts[1].totalDocs})
            </Link>
          </nav>
          {campaigns.docs.length > 1 && (
            <nav className="an-filters" aria-label="Campagne">
              <Link href={href(tab, null)} prefetch={false} className={`an-filter${!campaignFilter ? " an-filter--on" : ""}`}>
                Toutes les campagnes
              </Link>
              {(campaigns.docs as { id: number | string; name: string }[]).map((c) => (
                <Link key={c.id} href={href(tab, String(c.id))} prefetch={false} className={`an-filter${campaignFilter === String(c.id) ? " an-filter--on" : ""}`}>
                  {c.name}
                </Link>
              ))}
            </nav>
          )}
        </div>

        {cards.length === 0 ? (
          <p className="ads-queue__empty">
            {tab === "a-valider" ? (
              <>
                Rien à valider. Les créas arrivent ici quand l&apos;agent d&apos;une{" "}
                <Link href="/admin/collections/ad-campaigns" prefetch={false}>
                  campagne
                </Link>{" "}
                les dépose, avec leur brief Claude Design.
              </>
            ) : (
              "Aucune créa validée pour l'instant."
            )}
          </p>
        ) : tab === "validees" ? (
          <>
            {list.totalDocs > cards.length && (
              <p className="ads-queue__limit">
                Les {VALIDATED_LIMIT} plus récentes sur {list.totalDocs}.
              </p>
            )}
            {[...byCampaign.entries()].map(([id, group]) => (
              <section key={id} className="ads-queue__group">
                <header className="ads-queue__group-head">
                  <h2>{group[0].campaign?.name ?? "Sans campagne"}</h2>
                  {id && (
                    <a className="tim-btn tim-btn--primary" href={`/api/admin/ads/campaigns/${id}/download`}>
                      Télécharger la campagne (ZIP)
                    </a>
                  )}
                </header>
                {group.map((c) => (
                  <CreativeCard key={String(c.id)} c={c} logos={logos} />
                ))}
              </section>
            ))}
          </>
        ) : (
          (() => {
            // Le dernier passage de chaque campagne seulement : un plan plus ancien est remplacé.
            const latest = new Map<string, AgentProposal>();
            for (const p of proposals) if (!latest.has(String(p.campagne.id))) latest.set(String(p.campagne.id), p);
            const withBrief = cards.filter((c) => stageOf(c) !== "sans-brief");
            const legacy = cards.filter((c) => stageOf(c) === "sans-brief");
            const count = (st: CardStage) => withBrief.filter((c) => stageOf(c) === st).length;
            const groups = new Map<string, CardCreative[]>();
            for (const c of withBrief) {
              const k = String(c.campaign?.id ?? "");
              if (!groups.has(k)) groups.set(k, []);
              groups.get(k)!.push(c);
            }
            const todo: [CardStage, string][] = [
              ["creer", "à créer dans Claude Design"],
              ["importer", "fichiers à compléter"],
              ["valider", "prête(s) à valider"],
            ];
            return (
              <>
                <div className="ads-todo">
                  {todo.map(([st, label]) => (
                    <div key={st} className={`ads-todo__item ads-todo__item--${st}${count(st) ? "" : " ads-todo__item--zero"}`}>
                      <strong>{count(st)}</strong>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
                {[...groups.entries()].map(([id, group]) => (
                  <section key={id} className="ads-queue__group">
                    <header className="ads-queue__group-head">
                      <h2>{group[0].campaign?.name ?? "Sans campagne"}</h2>
                    </header>
                    {latest.get(id) && <ProposalCard p={latest.get(id)!} />}
                    {[...group]
                      .sort((a, b) => STAGE_ORDER[stageOf(a)] - STAGE_ORDER[stageOf(b)])
                      .map((c) => (
                        <CreativeCard key={String(c.id)} c={c} logos={logos} />
                      ))}
                  </section>
                ))}
                {legacy.length > 0 && (
                  <details className="ads-legacy">
                    <summary>
                      {legacy.length} ancienne(s) créa(s) sans brief Claude Design — d&apos;avant le 19/10, à refuser
                    </summary>
                    {legacy.map((c) => (
                      <CreativeCard key={String(c.id)} c={c} logos={logos} />
                    ))}
                  </details>
                )}
              </>
            );
          })()
        )}
      </>
    );
  }

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={initPageResult.locale}
      params={params}
      payload={payload}
      permissions={initPageResult.permissions}
      searchParams={searchParams}
      user={user ?? undefined}
      visibleEntities={initPageResult.visibleEntities}
    >
      <Gutter>
        <div className="an ads-dash">
          <header className="an-head">
            <h1 className="an-title">À valider</h1>
            <p className="ads-dash__sub">
              {regie === "meta"
                ? "Pour chaque pub : 1. créez-la dans Claude Design avec son brief, 2. importez les fichiers exportés, 3. validez."
                : `Les propositions de ${REGIE_AGENT[regie].name} sur ${REGIE_NAMES[regie]}, en attente d'une décision de la direction.`}
            </p>
          </header>
          {body}
        </div>
      </Gutter>
    </DefaultTemplate>
  );
}
