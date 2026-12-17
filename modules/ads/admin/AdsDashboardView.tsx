import type { AdminViewServerProps } from "payload";

import { DefaultTemplate } from "@payloadcms/next/templates";
import { Gutter } from "@payloadcms/ui";
import Link from "next/link";

import { compact } from "@/admin/dashboard/format";
import { Icons } from "@/admin/dashboard/icons";
import StatTile from "@/admin/dashboard/StatTile";
import { hasAdminRole, isDirection } from "@/core/access";
import { agentsOverview, type AgentsOverview } from "@/modules/ads/agent/overview";
import { CAMPAIGN_STATUSES } from "@/modules/ads/collections/AdCampaigns";
import { OBJECTIVES } from "@/modules/ads/lib/campaign-options";
import { PERIODS, buildAdsDashboard, deltaPct, periodDays, type AdsDashboard, type DashAccount, type DashCampaign, type DashMetric } from "@/modules/ads/lib/dashboard";
import { platformLabel } from "@/modules/ads/lib/platforms";
import { Card } from "@/modules/analytics/admin/ui";
import { DataTable, type Column } from "@/modules/analytics/admin/DataTable";

import { countRegieRequests, REGIE_AGENT } from "@/modules/ads/lib/regie-requests";

import { DailyChart } from "./DailyChart";
import { PlatformSpendChart } from "./PlatformSpendChart";
import { RegieTabs } from "./PlatformTabs";

/**
 * Publicité › Tableau de bord (/admin/publicite) — EN LECTURE (phase 0).
 *
 * L'ordre est celui du plan (§8) : d'abord ce qui attend une décision — c'est
 * l'écran qu'on ouvrira tous les matins —, puis l'état des comptes (un jeton qui
 * expire fige tout le reste), puis les chiffres.
 *
 * Tout vient de `ad-metrics-daily` et `ad-campaigns`, écrits par la synchro :
 * aucun appel à la régie ici. Server component, admin seul.
 */

const BASE = "/admin/publicite";

const STATUS_LABELS = Object.fromEntries(CAMPAIGN_STATUSES.map((s) => [s.value, s.label]));
const OBJECTIVE_LABELS = Object.fromEntries(OBJECTIVES.map((o) => [o.value, o.label]));

const COLUMNS: Column[] = [
  { key: "name", label: "Campagne" },
  { key: "platform", label: "Régie", format: "badge", labels: { meta: "Meta Ads", google: "Google Ads", chatgpt: "ChatGPT Ads" } },
  { key: "account", label: "Compte" },
  { key: "status", label: "État", format: "badge", labels: STATUS_LABELS, tones: { active: "ok", "en-pause": "warn", terminee: "muted", brouillon: "muted" } },
  { key: "objective", label: "Objectif", format: "badge", labels: OBJECTIVE_LABELS },
  { key: "spend", label: "Dépense", format: "eur" },
  { key: "impressions", label: "Impressions", format: "int" },
  { key: "clicks", label: "Clics", format: "int" },
  { key: "ctr", label: "Taux de clic", format: "pct" },
  { key: "siteLeads", label: "Demandes du site", format: "int" },
  { key: "leads", label: "Conversions (régie)", format: "int" },
  { key: "cpl", label: "Coût par conversion", format: "eur" },
];

/** Le comparatif des régies (onglet « Toutes »). */
const PLATFORM_COLUMNS: Column[] = [
  { key: "label", label: "Régie" },
  { key: "activeCampaigns", label: "Campagnes actives", format: "int" },
  { key: "spend", label: "Dépense", format: "eur" },
  { key: "share", label: "Part du budget", format: "pct" },
  { key: "perDay", label: "Par jour", format: "eur" },
  { key: "clicks", label: "Clics", format: "int" },
  { key: "ctr", label: "Taux de clic", format: "pct" },
  { key: "cpc", label: "Coût par clic", format: "eur" },
  { key: "siteLeads", label: "Demandes du site", format: "int" },
  { key: "costPerSiteLead", label: "Coût par demande", format: "eur" },
];
const regieName = (p: string) => (p === "meta" ? "Meta Ads" : platformLabel(p));

const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: n >= 1000 ? 0 : 2 });
const when = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
const pctLabel = (d: number | null) => (d == null ? undefined : `${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d).toLocaleString("fr-FR")} %`);

function Filters({ d, platform }: { d: AdsDashboard; platform: string | null }) {
  const href = (p: string | null, days: number) => {
    const q = new URLSearchParams();
    if (p) q.set("regie", p);
    if (days !== 30) q.set("j", String(days));
    const s = q.toString();
    return s ? `${BASE}?${s}` : BASE;
  };
  const hrefs = { all: href(null, d.period.days), meta: href("meta", d.period.days), google: href("google", d.period.days), chatgpt: href("chatgpt", d.period.days) };
  return (
    <div className="ads-dash__filters">
      {/* Les trois régies, toujours (17/12/2026) : une régie sans compte dit pourquoi, au lieu de disparaître. */}
      <RegieTabs active={platform} hrefs={hrefs} />
      <nav className="an-filters" aria-label="Période">
        {PERIODS.map((n) => (
          <Link key={n} href={href(platform, n)} prefetch={false} className={`an-filter${n === d.period.days ? " an-filter--on" : ""}`}>
            {n} jours
          </Link>
        ))}
      </nav>
    </div>
  );
}

/**
 * Les agents ne se pilotent plus d'ici (décision du 12/11/2026) : ils ont leur
 * page, Équipe IA, réservée à la direction. Il en reste ce qui sert à lire ce
 * tableau de bord — la dépense IA du jour face au plafond — et le chemin.
 */
function AgentsCard({ o }: { o: AgentsOverview }) {
  const pct = o.jour.plafond ? Math.min(100, Math.round((o.jour.depense / o.jour.plafond) * 100)) : 0;
  const running = o.campagnes.filter((c) => c.enCours).length;
  return (
    <section className="ads-dash__agents">
      <header className="ads-dash__agents-head">
        <strong>Équipe IA</strong>
        <span>{running ? `${running} passage${running > 1 ? "s" : ""} en cours` : "Aucun passage en cours"}</span>
        <span>
          IA aujourd&apos;hui : {eur(o.jour.depense)} sur {eur(o.jour.plafond)}
        </span>
        <span className={`ads-room__bar${pct >= 90 ? " ads-room__bar--high" : ""}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Plafond du jour des agents">
          <span style={{ width: `${pct}%` }} />
        </span>
        <Link href="/admin/equipe-ia" prefetch={false}>
          Voir l&apos;équipe →
        </Link>
      </header>
    </section>
  );
}

export function Report({
  d,
  platform,
  toValidate = 0,
  toConfirm = 0,
  agents,
  regieRequests = { google: 0, chatgpt: 0 },
}: {
  d: AdsDashboard;
  platform: string | null;
  toValidate?: number;
  toConfirm?: number;
  agents?: AgentsOverview;
  regieRequests?: Record<"google" | "chatgpt", number>;
}) {
  const metaSide = !platform || platform === "meta";
  const readOnlyRegie = platform === "google" || platform === "chatgpt" ? platform : null;
  const accountsHref = "/admin/collections/ad-accounts";
  const compared = `vs les ${d.period.days} jours précédents`;
  const delta = (cur: number, prev: number) => deltaPct(cur, prev, d.previous.covered);
  const tile = (cur: number, prev: number) => {
    const v = delta(cur, prev);
    return v == null ? {} : { delta: v, deltaLabel: pctLabel(v), deltaTitle: compared };
  };

  return (
    <>
      {d.simulated && (
        <p className="ads-simulated">
          <strong>Données simulées</strong> : ces chiffres incluent le compte « [SIMULÉ] », inventé pour tester l&apos;écran. Archivez-le
          une fois le vrai compte connecté — les comptes archivés ne sont plus comptés ici.
        </p>
      )}

      {/* 1. Ce qui attend une décision — en tête, même vide. Google Ads, ChatGPT Ads : les propositions de leur agent. */}
      {readOnlyRegie && (
        <section className={`ads-dash__todo${regieRequests[readOnlyRegie] ? " ads-dash__todo--active" : ""}`}>
          <span className="ads-dash__todo-count">{regieRequests[readOnlyRegie]}</span>
          <span className="ads-dash__todo-text">
            <strong>À valider</strong>
            <span>
              {regieRequests[readOnlyRegie]
                ? `${regieRequests[readOnlyRegie]} proposition${regieRequests[readOnlyRegie] > 1 ? "s" : ""} de ${REGIE_AGENT[readOnlyRegie].name} attend${regieRequests[readOnlyRegie] > 1 ? "ent" : ""} une décision. `
                : `Rien de ${REGIE_AGENT[readOnlyRegie].name} pour l'instant. `}
              {regieName(readOnlyRegie)} se pilote dans sa console : le support lit, l&apos;agent propose, la direction décide.{" "}
              <Link href={`/admin/publicite/a-valider?regie=${readOnlyRegie}`} prefetch={false}>
                Ouvrir la file
              </Link>
            </span>
          </span>
        </section>
      )}
      {metaSide && (
        <section className={`ads-dash__todo${toValidate + toConfirm ? " ads-dash__todo--active" : ""}`}>
          <span className="ads-dash__todo-count">{toValidate + toConfirm}</span>
          <span className="ads-dash__todo-text">
            <strong>À valider</strong>
            <span>
              {toValidate + toConfirm ? (
                <>
                  {[
                    toValidate && `${toValidate} créa${toValidate > 1 ? "s" : ""}`,
                    toConfirm && `${toConfirm} consigne${toConfirm > 1 ? "s" : ""} pour l'agent`,
                  ]
                    .filter(Boolean)
                    .join(" et ")}{" "}
                  attend{toValidate + toConfirm > 1 ? "ent" : ""} une décision.{" "}
                  <Link href="/admin/publicite/a-valider" prefetch={false}>
                    Ouvrir la file
                  </Link>
                </>
              ) : (
                "Rien pour l'instant. Les créas générées (à la main ou par l'agent) arrivent ici, avec les consignes nées des refus."
              )}
            </span>
          </span>
        </section>
      )}

      {agents && metaSide && <AgentsCard o={agents} />}

      {/* 2. Les comptes : un jeton qui expire fige tout ce qui suit. */}
      {d.accounts.active === 0 && readOnlyRegie ? (
        <section className="ads-dash__accounts ads-dash__accounts--empty">
          <span>
            Aucun compte {regieName(readOnlyRegie)} synchronisé pour l&apos;instant : il se crée tout seul au prochain passage de la synchro (chaque nuit),
            avec l&apos;accès déjà posé pour {REGIE_AGENT[readOnlyRegie].name}.
          </span>
        </section>
      ) : d.accounts.active === 0 ? (
        <section className="ads-dash__accounts ads-dash__accounts--empty">
          <span>Aucun compte publicitaire suivi.</span>
          <Link href={accountsHref} prefetch={false} className="tim-btn tim-btn--primary">
            Connecter un compte
          </Link>
        </section>
      ) : d.alerts.length ? (
        <ul className="ads-dash__alerts">
          {d.alerts.map((a) => (
            <li key={String(a.id)} className={`ads-dash__alert ads-dash__alert--${a.tone}`}>
              <Link href={`${accountsHref}/${a.id}`} prefetch={false}>
                <strong>{a.name}</strong>
              </Link>{" "}
              — {a.message}
            </li>
          ))}
        </ul>
      ) : (
        <p className="ads-dash__accounts">
          {d.accounts.active} compte{d.accounts.active > 1 ? "s" : ""} suivi{d.accounts.active > 1 ? "s" : ""}, à jour
          {d.lastSyncAt ? ` — dernière synchro le ${when(d.lastSyncAt)}` : ""}.
          {d.accounts.archived ? ` ${d.accounts.archived} archivé${d.accounts.archived > 1 ? "s" : ""}, non compté${d.accounts.archived > 1 ? "s" : ""}.` : ""}{" "}
          <Link href={accountsHref} prefetch={false}>
            Gérer les comptes
          </Link>
        </p>
      )}

      {d.accounts.otherCurrency.length > 0 && (
        <p className="ads-dash__note">
          Non additionnés (devise autre que l&apos;euro) : {d.accounts.otherCurrency.join(", ")}.
        </p>
      )}

      {/* 3. Les chiffres. */}
      <div className="dash__kpis ads-dash__kpis">
        <StatTile
          icon={Icons.euro()}
          label="Dépense"
          value={eur(d.totals.spend)}
          sub={`${d.period.days} derniers jours, aujourd'hui compris`}
          sparkline={d.daily.map((p) => p.spend)}
          {...tile(d.totals.spend, d.previous.spend)}
        />
        <StatTile icon={Icons.users()} label="Impressions" value={compact(d.totals.impressions)} {...tile(d.totals.impressions, d.previous.impressions)} />
        <StatTile
          icon={Icons.target()}
          label="Clics"
          value={compact(d.totals.clicks)}
          sub={d.totals.ctr != null ? `taux de clic ${d.totals.ctr.toLocaleString("fr-FR")} %` : undefined}
          {...tile(d.totals.clicks, d.previous.clicks)}
        />
        <StatTile
          icon={Icons.inbox()}
          label="Demandes du site"
          value={compact(d.totals.siteLeads)}
          sub={d.totals.siteLeads ? `${eur(d.totals.spend / d.totals.siteLeads)} chacune` : "aucune sur la période"}
          sparkline={d.daily.map((p) => p.siteLeads)}
          tone="accent"
          {...tile(d.totals.siteLeads, d.previous.siteLeads)}
        />
        <StatTile
          icon={Icons.target()}
          label="Conversions (comptées par la régie)"
          value={compact(d.totals.leads)}
          sub={d.totals.cpl != null ? `${eur(d.totals.cpl)} chacune` : "aucune sur la période"}
          sparkline={d.daily.map((p) => p.leads)}
          {...tile(d.totals.leads, d.previous.leads)}
        />
      </div>

      <div className="an-grid">
        {!platform ? (
          <>
            <Card wide title="Ce qu'on paie par jour, régie par régie" sub="La dépense de chaque jour, empilée par régie. Le dernier jour est partiel : il se complète à la synchro suivante.">
              <PlatformSpendChart data={d.dailyByPlatform} platforms={d.byPlatform.map((p) => p.platform)} />
            </Card>
            <Card
              wide
              title="Les trois régies"
              sub="Sur la période. « Demandes du site » : les formulaires rattachés à la régie par leur clic (le même compte pour les trois) ; c'est la base de comparaison, pas les conversions que chaque régie compte à sa façon."
            >
              <DataTable
                columns={PLATFORM_COLUMNS}
                rows={d.byPlatform.map((p) => ({
                  ...p,
                  label: regieName(p.platform),
                  share: d.totals.spend ? Math.round((p.spend / d.totals.spend) * 1000) / 10 : null,
                  perDay: Math.round((p.spend / d.period.days) * 100) / 100,
                }))}
                sort={{ key: "spend", dir: "desc" }}
                csv={`publicite-regies-${d.period.days}j`}
                emptyText="Aucune régie suivie."
              />
            </Card>
          </>
        ) : (
          <Card
            wide
            title={`Dépense et conversions, jour par jour — ${regieName(platform)}`}
            sub="La dépense en barres (échelle de gauche), les conversions comptées par la régie en ligne (échelle de droite). Le dernier jour est partiel : il se complète à la synchro suivante."
          >
            <DailyChart data={d.daily} />
          </Card>
        )}
        <Card
          wide
          title="Campagnes"
          sub="Chiffres de la période. « Demandes du site » : les formulaires rattachés à la campagne par leur clic ; « conversions » : ce que compte la régie elle-même."
        >
          <DataTable
            columns={platform ? COLUMNS.filter((c) => c.key !== "platform") : COLUMNS}
            rows={d.campaigns}
            sort={{ key: "spend", dir: "desc" }}
            csv={`publicite-campagnes-${platform ?? "toutes"}-${d.period.days}j`}
            searchKeys={["name", "account"]}
            emptyText="Aucune campagne : elles apparaissent à la première synchro d'un compte."
          />
        </Card>
      </div>
    </>
  );
}

export default async function AdsDashboardView(view: AdminViewServerProps) {
  const { initPageResult, params, searchParams } = view;
  const { req } = initPageResult;
  const { payload, user } = req;
  const sp = (await searchParams) ?? {};
  const days = periodDays(sp.j);
  const platform = typeof sp.regie === "string" && sp.regie ? sp.regie : null;

  let body: React.ReactNode = <p className="an-empty">Cet écran est réservé aux administrateurs.</p>;
  if (hasAdminRole(user)) {
    const now = new Date();
    // Deux périodes : l'actuelle, et la précédente pour les écarts.
    const from = new Date(now.getTime() - (2 * days + 1) * 86_400_000).toISOString().slice(0, 10);
    const [accounts, campaigns, metrics, toValidate, toConfirm, agents, regieRequests] = await Promise.all([
      payload.find({ collection: "ad-accounts", pagination: false, depth: 0, overrideAccess: true }),
      payload.find({ collection: "ad-campaigns", pagination: false, depth: 0, overrideAccess: true }),
      payload.find({
        collection: "ad-metrics-daily",
        where: { and: [{ level: { equals: "campaign" } }, { day: { greater_than_equal: from } }] },
        pagination: false,
        depth: 0,
        overrideAccess: true,
        select: { account: true, platform: true, externalId: true, day: true, spend: true, impressions: true, clicks: true, leads: true, siteLeads: true } as never,
      }),
      payload.count({ collection: "ad-creatives", where: { status: { equals: "a-valider" } }, overrideAccess: true }),
      payload.count({ collection: "ad-instructions", where: { status: { equals: "proposee" } }, overrideAccess: true }),
      // La carte « Équipe IA » n'est montrée qu'à la direction : inutile de la calculer pour les autres.
      isDirection(user) ? agentsOverview(payload, now) : Promise.resolve(undefined),
      countRegieRequests(payload).catch(() => ({ google: 0, chatgpt: 0 })),
    ]);
    const d = buildAdsDashboard({
      accounts: accounts.docs as DashAccount[],
      campaigns: campaigns.docs as DashCampaign[],
      metrics: metrics.docs as unknown as DashMetric[],
      now,
      days,
      platform,
    });
    body = (
      <>
        <Filters d={d} platform={platform} />
        <Report d={d} platform={platform} toValidate={toValidate.totalDocs} toConfirm={toConfirm.totalDocs} agents={agents} regieRequests={regieRequests} />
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
            <h1 className="an-title">Publicité</h1>
            <p className="ads-dash__sub">{platform ? regieName(platform) : "Toutes les régies"} — en lecture : rien ne se modifie d&apos;ici chez la régie.</p>
          </header>
          {body}
        </div>
      </Gutter>
    </DefaultTemplate>
  );
}
