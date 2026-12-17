"use client";

import { useMemo, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { LINE_WIDTH, axisStyle, gridProps, lineActiveDot, useChartColors } from "@/modules/analytics/admin/charts";
import { Fold, Kpi } from "@/modules/analytics/admin/ui";
import {
  DAY_MIN_CLICKS,
  DAY_MIN_IMPRESSIONS,
  METRICS,
  lastDays,
  metricOf,
  metricSeries,
  summarizeVisuals,
  total,
  verdict,
  type CampaignData,
  type Counts,
  type MetricKey,
  type VisualSummary,
} from "@/modules/ads/lib/campaign-results";

/**
 * Campagne › Résultats, côté écran (17/12/2026). Une période (7, 30, 90 jours ou tout), les chiffres clés, la courbe
 * de la métrique choisie — une ligne par visuel, ou la campagne entière —, puis chaque visuel avec ce qu'il a produit.
 * La couleur d'un visuel est la même partout (courbe, carte, part de la dépense) : elle suit le visuel, pas son rang.
 */

const PERIODS = [
  { label: "7 j", days: 7 },
  { label: "30 j", days: 30 },
  { label: "90 j", days: 90 },
  { label: "Tout", days: null },
] as const;

type Unit = (typeof METRICS)[number]["unit"];
const fmt = (v: number | null | undefined, unit: Unit): string => {
  if (v == null || !Number.isFinite(v)) return "—";
  if (unit === "eur") return v.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: v >= 100 ? 0 : 2 });
  if (unit === "eur2") return v.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (unit === "pct") return `${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
  return Math.round(v).toLocaleString("fr-FR");
};
const axisFmt = (v: number, unit: Unit) => {
  if (unit === "pct") return `${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
  if (unit === "eur" || unit === "eur2") return `${v.toLocaleString("fr-FR", { maximumFractionDigits: unit === "eur2" ? 2 : 0 })} €`;
  return v >= 1000 ? `${(v / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} k` : String(v);
};
const dayShort = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const dayLong = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const unitOf = (k: MetricKey) => METRICS.find((m) => m.key === k)!.unit;

/**
 * `noun` : ce qu'on compare. Meta : des visuels ; ChatGPT Ads : des annonces (titre de la carte). Une campagne sans
 * détail par publicité (Google Ads, Réseau de recherche) n'a qu'une série : ni comparaison ni « par visuel ».
 */
export function CampaignResultsView({ data, noun = "visuel" }: { data: CampaignData; noun?: "visuel" | "annonce" }) {
  const c = useChartColors();
  const [periodDays, setPeriodDays] = useState<number | null>(30);
  const [metric, setMetric] = useState<MetricKey>("clicks");
  const multi = data.visuals.length > 1;
  const [byVisualPick, setByVisual] = useState(true);
  const byVisual = multi && byVisualPick;
  const nouns = `${noun}s`;
  const which = noun === "annonce" ? "Quelle annonce" : "Quel visuel";
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const period = useMemo(() => lastDays(data.days, periodDays), [data.days, periodDays]);
  const { visuals, campaign } = useMemo(() => summarizeVisuals(data, period), [data, period]);
  const series = useMemo(() => metricSeries(data, period, metric), [data, period, metric]);
  // La couleur suit le visuel (son rang sur toute la campagne), pas sa place sur la période.
  const colorOf = (key: string) => c.series[data.visuals.findIndex((v) => v.key === key) % c.series.length] ?? c.other;
  const shown = data.visuals.filter((v) => !hidden.has(v.key));
  const unit = unitOf(metric);
  const sentence = multi ? verdict(visuals) : null;

  // Les petites courbes des chiffres clés : la campagne, jour par jour sur la période.
  const daily = useMemo(() => {
    const idx = new Map(data.days.map((d, i) => [d, i]));
    return period.map((d) => total(data.visuals.map((v) => v.days[idx.get(d)!])));
  }, [data, period]);
  const spark = (k: MetricKey) => daily.map((d: Counts) => metricOf(d, k));
  const first = period[0];
  const last = period[period.length - 1];

  return (
    <section className="cr">
      <div className="cr-bar">
        <div className="cr-seg" role="group" aria-label="Période">
          {PERIODS.map((p) => (
            <button key={p.label} type="button" className={`cr-seg__btn${periodDays === p.days ? " is-on" : ""}`} aria-pressed={periodDays === p.days} onClick={() => setPeriodDays(p.days)}>
              {p.label}
            </button>
          ))}
        </div>
        {first && (
          <span className="cr-bar__range">
            du {dayShort(first)} au {dayShort(last)}
            {multi ? ` · ${visuals.filter((v) => v.active).length} ${visuals.filter((v) => v.active).length > 1 ? nouns : noun} diffusé${noun === "annonce" ? "e" : ""}${visuals.filter((v) => v.active).length > 1 ? "s" : ""}` : ""}
          </span>
        )}
      </div>

      {sentence && <p className="an-story cr-story">{sentence}</p>}

      <div className="cr-kpis">
        <Kpi tone="red" label="Dépense" value={fmt(campaign.spend, "eur")} sub={`${fmt(campaign.impressions > 0 ? (campaign.spend / campaign.impressions) * 1000 : null, "eur2")} les 1 000 vues`} spark={spark("spend")} />
        <Kpi tone="slate" label="Impressions" value={fmt(campaign.impressions, "int")} spark={spark("impressions")} />
        <Kpi tone="blue" label="Clics" value={fmt(campaign.clicks, "int")} sub={`${fmt(metricOf(campaign, "ctr"), "pct")} de clics`} spark={spark("clicks")} />
        <Kpi tone="amber" label="Coût par clic" value={fmt(metricOf(campaign, "cpc"), "eur2")} spark={spark("cpc")} />
        <Kpi tone="green" label="Demandes du site" value={fmt(campaign.siteLeads, "int")} sub={campaign.siteLeads ? `${fmt(campaign.spend / campaign.siteLeads, "eur")} chacune · ${campaign.qualifiedLeads} qualifiée${campaign.qualifiedLeads > 1 ? "s" : ""}` : "aucune sur la période"} spark={spark("siteLeads")} />
      </div>

      <section className="an-card cr-chart">
        <header className="cr-chart__head">
          <div>
            <h2 className="an-card__title">Jour par jour</h2>
            <p className="an-card__sub">{byVisual ? `Une courbe par ${noun} : cliquez ${noun === "annonce" ? "une annonce" : "un visuel"} de la légende pour ${noun === "annonce" ? "la" : "le"} masquer.` : "La campagne entière."}
              {byVisual && (metric === "ctr" || metric === "cpc") ? ` Un jour à moins de ${metric === "ctr" ? `${DAY_MIN_IMPRESSIONS} impressions` : `${DAY_MIN_CLICKS} clics`} n'a pas de taux : trop peu pour qu'il veuille dire quelque chose.` : ""}</p>
          </div>
          {multi && (
            <div className="cr-seg cr-seg--small" role="group" aria-label="Affichage">
              <button type="button" className={`cr-seg__btn${byVisual ? " is-on" : ""}`} aria-pressed={byVisual} onClick={() => setByVisual(true)}>
                Par {noun}
              </button>
              <button type="button" className={`cr-seg__btn${!byVisual ? " is-on" : ""}`} aria-pressed={!byVisual} onClick={() => setByVisual(false)}>
                Campagne
              </button>
            </div>
          )}
        </header>

        <div className="cr-metrics" role="group" aria-label="Métrique">
          {METRICS.map((m) => (
            <button key={m.key} type="button" className={`cr-metric${metric === m.key ? " is-on" : ""}`} aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}>
              <span className="cr-metric__label">{m.label}</span>
              <span className="cr-metric__value">{fmt(metricOf(campaign, m.key), m.unit)}</span>
            </button>
          ))}
        </div>

        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={series} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="cr-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={c.revenue} stopOpacity={0.22} />
                <stop offset="100%" stopColor={c.revenue} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid {...gridProps(c)} />
            <XAxis dataKey="day" tickFormatter={dayShort} tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} interval="preserveStartEnd" minTickGap={24} />
            <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} width={58} tickFormatter={(v: number) => axisFmt(v, unit)} allowDecimals={unit !== "int"} />
            <Tooltip
              cursor={{ stroke: c.muted, strokeDasharray: "3 3" }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const items = [...payload].filter((p) => p.value != null).sort((a, b) => Number(b.value) - Number(a.value));
                return (
                  <div className="an-tip">
                    <div className="an-tip__title">{dayLong(String(label))}</div>
                    {items.map((p) => (
                      <div key={String(p.dataKey)} className="an-tip__row">
                        <span className="an-tip__key" style={{ background: p.color }} />
                        <span className="an-tip__value">{fmt(Number(p.value), unit)}</span>
                        <span className="an-tip__name">{p.name}</span>
                      </div>
                    ))}
                  </div>
                );
              }}
            />
            {byVisual ? (
              shown.map((v) => (
                <Line
                  key={v.key}
                  name={v.label}
                  type="linear"
                  dataKey={v.key}
                  stroke={colorOf(v.key)}
                  strokeWidth={LINE_WIDTH}
                  dot={false}
                  activeDot={lineActiveDot(c, colorOf(v.key))}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              ))
            ) : (
              <Area name="Campagne" type="linear" dataKey="campaign" stroke={c.revenue} strokeWidth={LINE_WIDTH} fill="url(#cr-fill)" dot={false} activeDot={lineActiveDot(c, c.revenue)} connectNulls={false} isAnimationActive={false} />
            )}
          </ComposedChart>
        </ResponsiveContainer>

        {byVisual && (
          <div className="cr-legend">
            {data.visuals.map((v) => {
              const off = hidden.has(v.key);
              return (
                <button
                  key={v.key}
                  type="button"
                  className={`cr-legend__item${off ? " is-off" : ""}`}
                  aria-pressed={!off}
                  onClick={() =>
                    setHidden((h) => {
                      const n = new Set(h);
                      if (n.has(v.key)) n.delete(v.key);
                      else n.add(v.key);
                      return n;
                    })
                  }
                >
                  <span className="cr-legend__dot" style={{ background: colorOf(v.key) }} />
                  {v.label}
                  {v.creative?.hook && <span className="cr-legend__hook">{v.creative.hook}</span>}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {multi && (
        <section className="cr-visuals">
          <header className="cr-visuals__head">
            <h2 className="an-card__title">{which} apporte quoi</h2>
            <p className="an-card__sub">
              Sur la période, du plus gros budget au plus petit. Un taux n&apos;est comparé qu&apos;au-delà de 500 impressions (taux de clic) ou de 30 clics (coût par clic).
            </p>
          </header>
          <div className="cr-visuals__grid">
            {visuals.map((v) => (
              <VisualCard key={v.key} v={v} color={colorOf(v.key)} metric={metric} values={series.map((r) => (r[v.key] as number | null) ?? null)} />
            ))}
          </div>
        </section>
      )}

      <Fold title="Le détail jour par jour" sub="Toute la campagne, du plus récent au plus ancien">
        <table className="ads-results__table">
          <thead>
            <tr>
              <th scope="col">Jour</th>
              <th scope="col">Dépense</th>
              <th scope="col">Impressions</th>
              <th scope="col">Clics</th>
              <th scope="col">Taux de clic</th>
              <th scope="col">Coût par clic</th>
              <th scope="col">Demandes</th>
            </tr>
          </thead>
          <tbody>
            {period
              .map((d, i) => ({ d, t: daily[i] }))
              .reverse()
              .map(({ d, t }) => (
                <tr key={d}>
                  <th scope="row">{dayLong(d)}</th>
                  <td>{fmt(t.spend, "eur2")}</td>
                  <td>{fmt(t.impressions, "int")}</td>
                  <td>{fmt(t.clicks, "int")}</td>
                  <td>{fmt(metricOf(t, "ctr"), "pct")}</td>
                  <td>{fmt(metricOf(t, "cpc"), "eur2")}</td>
                  <td>{fmt(t.siteLeads, "int")}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </Fold>
    </section>
  );
}

function VisualCard({ v, color, metric, values }: { v: VisualSummary; color: string; metric: MetricKey; values: (number | null)[] }) {
  const cr = v.creative;
  const m = METRICS.find((x) => x.key === metric)!;
  return (
    <article className={`cr-vis${v.active ? "" : " is-idle"}`} style={{ "--vis": color } as React.CSSProperties}>
      <div className="cr-vis__media">
        {cr?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cr.imageUrl} alt="" loading="lazy" />
        ) : cr?.videoUrl ? (
          <video
            src={`${cr.videoUrl}#t=0.5`}
            muted
            playsInline
            loop
            preload="metadata"
            onMouseEnter={(e) => void e.currentTarget.play().catch(() => null)}
            onMouseLeave={(e) => e.currentTarget.pause()}
          />
        ) : (
          <span className="cr-vis__nomedia">Pas d&apos;aperçu</span>
        )}
        <span className="cr-vis__tag">
          <span className="cr-vis__dot" />
          {v.label}
        </span>
      </div>
      <div className="cr-vis__body">
        <h3 className="cr-vis__hook">{cr?.hook || v.label}</h3>
        {cr?.angle && <p className="cr-vis__angle">{cr.angle}</p>}
        {v.badges.length > 0 && (
          <div className="cr-vis__badges">
            {v.badges.map((b) => (
              <span key={b} className="cr-badge">
                {b}
              </span>
            ))}
          </div>
        )}
        {!v.active && <p className="cr-vis__idle">Pas diffusé sur la période.</p>}
        <div className="cr-vis__share" title={`${Math.round(v.spendShare * 100)} % de la dépense de la période`}>
          <span style={{ width: `${Math.max(v.spendShare * 100, v.counts.spend > 0 ? 2 : 0)}%` }} />
        </div>
        <dl className="cr-vis__stats">
          <div>
            <dt>Dépense</dt>
            <dd>
              {fmt(v.counts.spend, "eur")} <small>{Math.round(v.spendShare * 100)} %</small>
            </dd>
          </div>
          <div>
            <dt>Impressions</dt>
            <dd>{fmt(v.counts.impressions, "int")}</dd>
          </div>
          <div>
            <dt>Clics</dt>
            <dd>{fmt(v.counts.clicks, "int")}</dd>
          </div>
          <div>
            <dt>Taux de clic</dt>
            <dd>{fmt(v.rates.ctr, "pct")}</dd>
          </div>
          <div>
            <dt>Coût par clic</dt>
            <dd>{fmt(v.rates.cpc, "eur2")}</dd>
          </div>
          <div>
            <dt>Demandes</dt>
            <dd>
              {fmt(v.counts.siteLeads, "int")}
              {v.counts.qualifiedLeads > 0 && <small> · {v.counts.qualifiedLeads} qualifiée{v.counts.qualifiedLeads > 1 ? "s" : ""}</small>}
            </dd>
          </div>
        </dl>
        <div className="cr-vis__spark">
          <span>{m.label}, jour par jour</span>
          <MiniLine values={values} color={color} />
        </div>
      </div>
    </article>
  );
}

/** Une petite courbe sans axes : la forme suffit, le détail est dans le grand graphique. */
function MiniLine({ values, color }: { values: (number | null)[]; color: string }) {
  const w = 220;
  const h = 36;
  const nums = values.filter((x): x is number => x != null);
  if (nums.length < 2) return <svg className="cr-mini" viewBox={`0 0 ${w} ${h}`} aria-hidden />;
  const max = Math.max(...nums);
  const min = Math.min(0, ...nums);
  const span = max - min || 1;
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const parts: string[] = [];
  let open = false;
  values.forEach((v, i) => {
    if (v == null) {
      open = false;
      return;
    }
    const x = (i * step).toFixed(1);
    const y = (h - 3 - ((v - min) / span) * (h - 6)).toFixed(1);
    parts.push(`${open ? "L" : "M"}${x},${y}`);
    open = true;
  });
  return (
    <svg className="cr-mini" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      <path d={parts.join(" ")} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
