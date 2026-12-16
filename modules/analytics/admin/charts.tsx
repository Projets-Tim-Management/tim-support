"use client";

import { useEffect, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Sankey,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { Bucket, MonthPoint, PartnerStat, ProfileStat } from "@/modules/analytics/lib/billing";
import type { FlowLink, FlowNode, FunnelStep } from "@/modules/analytics/lib/pipeline";
import { eur } from "@/modules/partner/lib/format";
import type { LineKey } from "@/modules/partner/lib/pricing";

/**
 * Les graphiques de l'écran « Analyses → Facturation », sur Recharts.
 *
 * Règles tenues ici (skill dataviz) : un seul axe par graphique, marques
 * fines, grille en trait fin recessif, une série = une couleur FIXE par
 * entité (jamais par rang), légende dès deux séries, valeurs directes
 * seulement aux extrémités, infobulle sur tout. Les couleurs viennent des
 * jetons `--tim-chart-*` lus au montage — Recharts veut des valeurs, pas des
 * `var()`.
 */

/** Les couleurs des données, lues sur styles/_ui-colors.scss : la palette, puis les rôles financiers. */
export type Colors = { series: string[]; revenue: string; expense: string; profit: string; other: string; muted: string; grid: string; text: string; textMuted: string; surface: string };

// Avant la lecture des jetons (premier rendu) : les mêmes valeurs que _ui-colors.scss.
const FALLBACK: Colors = {
  series: ["#4c5fd5", "#14998c", "#c98204", "#d9467a", "#7c5cd6", "#0a8fb3", "#b7742f"],
  revenue: "#4c5fd5",
  expense: "#e5484d",
  profit: "#14998c",
  other: "#9aa1ad",
  muted: "#cfd3da",
  grid: "#eef0f3",
  text: "#505050",
  textMuted: "#8a8f98",
  surface: "#ffffff",
};

/** Les jetons, lus une fois sur :root — même palette que le reste de l'admin. */
export function useChartColors(): Colors {
  const [colors, setColors] = useState<Colors>(FALLBACK);
  useEffect(() => {
    const css = getComputedStyle(document.documentElement);
    const read = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    setColors({
      series: [1, 2, 3, 4, 5, 6, 7].map((i) => read(`--tim-chart-${i}`, FALLBACK.series[i - 1])),
      revenue: read("--tim-chart-revenue", FALLBACK.revenue),
      expense: read("--tim-chart-expense", FALLBACK.expense),
      profit: read("--tim-chart-profit", FALLBACK.profit),
      other: read("--tim-chart-other", FALLBACK.other),
      muted: read("--tim-chart-muted", FALLBACK.muted),
      grid: read("--tim-chart-grid", FALLBACK.grid),
      text: read("--tim-foreground", FALLBACK.text),
      textMuted: read("--tim-muted", FALLBACK.textMuted),
      surface: read("--tim-white", FALLBACK.surface),
    });
  }, []);
  return colors;
}

/** Ordre FIXE des profils dans la palette : Admin = 1 … Compagnon = 5, Visuel = 6, Bureau = 7 ; Magasinier, au-delà de
 * la palette, prend la couleur « autre » (la barre porte son nom, la couleur n'identifie rien seule). */
const PROFILE_SLOT: Record<LineKey, number> = { admin: 0, conducteur: 1, chefChantier: 2, chefEquipe: 3, compagnon: 4, visuel: 5, bureau: 6, magasinier: 7, agence: 8 };

export const monthLabel = (iso: string, long = false) =>
  new Date(iso).toLocaleDateString("fr-FR", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit", timeZone: "UTC" });

/** Ticks d'axe en € compacts : 1 200 → « 1,2 k€ ». */
export const compactEur = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} k€` : `${v} €`);

type TipRow = { name: string; value: number; color: string };
type TipPayload = readonly { name?: string | number; value?: number | string | readonly (number | string)[]; color?: string; fill?: string }[];

/** Infobulle commune : le mois en titre, puis une ligne par série, la valeur en gras. */
export function Tip({ active, label, payload, title, unit = "eur" }: { active?: boolean; label?: string | number; payload?: TipPayload; title?: string; unit?: "eur" | "int" | "days" }) {
  if (!active || !payload?.length) return null;
  // Une valeur absente (null) n'est pas un zéro : la ligne n'apparaît pas.
  const rows: TipRow[] = payload.filter((p) => p.value != null).map((p) => ({ name: String(p.name ?? ""), value: Number(p.value), color: p.color ?? p.fill ?? "" }));
  const fmt = (v: number) => (unit === "eur" ? eur.format(v) : unit === "days" ? `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} j` : v.toLocaleString("fr-FR"));
  return (
    <div className="an-tip">
      <div className="an-tip__title">{title ?? String(label ?? "")}</div>
      {rows.map((r) => (
        <div key={r.name} className="an-tip__row">
          <span className="an-tip__key" style={{ background: r.color }} />
          <span className="an-tip__value">{fmt(r.value)}</span>
          <span className="an-tip__name">{r.name}</span>
        </div>
      ))}
    </div>
  );
}

export const axisStyle = (c: Colors) => ({ fontSize: 11, fill: c.textMuted });

/* ─── Le dessin commun à tous les graphiques (accueil compris) ───────────────
   Bâtons en DÉGRADÉ de leur couleur — franc à l'extrémité qui porte la valeur,
   presque effacé à la base : c'est la masse qui compte, pas l'aplat ; coins
   6 px ; grille pointillée sans axe tracé ; lignes fines à points évidés ;
   légende à puces rondes. Un seul endroit pour ces réglages : un graphique de
   plus reprend ces briques, il ne les réinvente pas. */

/** Les `<defs>` de dégradés, un par couleur. `horizontal` pour les barres couchées. */
export function Gradients({ entries, horizontal = false }: { entries: { id: string; color: string }[]; horizontal?: boolean }) {
  return (
    <defs>
      {entries.map((e) => (
        <linearGradient key={e.id} id={e.id} x1="0" y1="0" x2={horizontal ? "1" : "0"} y2={horizontal ? "0" : "1"}>
          {horizontal ? (
            <>
              <stop offset="0%" stopColor={e.color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={e.color} stopOpacity={0.95} />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor={e.color} stopOpacity={0.9} />
              <stop offset="100%" stopColor={e.color} stopOpacity={0.18} />
            </>
          )}
        </linearGradient>
      ))}
    </defs>
  );
}

export const gradientId = (scope: string, key: string | number) => `an-grad-${scope}-${String(key).replace(/[^a-z0-9_-]/gi, "")}`;
export const gradientFill = (id: string) => `url(#${id})`;

/** Coins arrondis des bâtons : debout, puis couchés. */
export const BAR_RADIUS: [number, number, number, number] = [6, 6, 0, 0];
export const HBAR_RADIUS: [number, number, number, number] = [0, 6, 6, 0];

/** Grille pointillée, horizontale seulement (ou verticale pour les barres couchées). */
export const gridProps = (c: Colors, horizontalBars = false) =>
  horizontalBars
    ? { stroke: c.grid, strokeDasharray: "3 4", horizontal: false }
    : { stroke: c.grid, strokeDasharray: "3 4", vertical: false };

/** Point évidé : anneau de la couleur de la série, cœur blanc. */
export const lineDot = (c: Colors, color: string) => ({ r: 3.5, fill: c.surface, stroke: color, strokeWidth: 2 });
export const lineActiveDot = (c: Colors, color: string) => ({ r: 6, fill: color, stroke: c.surface, strokeWidth: 2 });
export const LINE_WIDTH = 2.25;

/** Légende à puces rondes, en texte atténué. */
/**
 * La légende : une pastille de couleur, le nom en encre neutre (le texte ne prend
 * jamais la couleur de la série), dans l'ordre des séries — Recharts les trie
 * par ordre alphabétique sinon.
 */
export const legendProps = (c: Colors) => ({
  iconType: "circle" as const,
  iconSize: 8,
  itemSorter: null,
  wrapperStyle: { fontSize: 12, paddingTop: 8 },
  formatter: (value: string) => <span style={{ color: c.text }}>{value}</span>,
});

/* ─── CA mensuel : attendu (fiches) vs facturé (Axonaut puis Pennylane) ──── */

export function RevenueChart({ data }: { data: MonthPoint[] }) {
  const c = useChartColors();
  const rows = data.map((p) => ({ ...p, label: monthLabel(p.month), long: monthLabel(p.month, true) }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={rows} margin={{ top: 12, right: 12, left: 0, bottom: 0 }} barCategoryGap="35%">
        <Gradients entries={[{ id: gradientId("revenue", 1), color: c.revenue }]} />
        <CartesianGrid {...gridProps(c)} />
        <XAxis dataKey="label" tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} />
        <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} tickFormatter={compactEur} width={64} />
        <Tooltip
          cursor={{ fill: c.grid, opacity: 0.6 }}
          content={(p) => <Tip {...p} title={p.payload?.[0]?.payload?.long} />}
        />
        <Legend {...legendProps(c)} />
        <Bar name="Facturé (HT) : Axonaut, puis Pennylane" dataKey="invoiced" fill={gradientFill(gradientId("revenue", 1))} radius={BAR_RADIUS} maxBarSize={24} isAnimationActive />
        <Area
          name="Attendu d'après les fiches (HT / mois)"
          type="monotone"
          dataKey="expected"
          stroke={c.series[1]}
          strokeWidth={LINE_WIDTH}
          fill={c.series[1]}
          fillOpacity={0.08}
          dot={lineDot(c, c.series[1])}
          activeDot={lineActiveDot(c, c.series[1])}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/* ─── Par profil : CA HT / mois, une couleur fixe par profil ─────────────── */

export function ProfileChart({ data }: { data: ProfileStat[] }) {
  const c = useChartColors();
  const rows = data.filter((p) => p.licences > 0);
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, rows.length * 44 + 24)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 72, left: 8, bottom: 4 }} barCategoryGap="30%">
        <Gradients horizontal entries={rows.map((r) => ({ id: gradientId("profile", r.key), color: c.series[PROFILE_SLOT[r.key]] ?? c.other }))} />
        <CartesianGrid {...gridProps(c, true)} />
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" width={150} tick={{ fontSize: 12, fill: c.text }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: c.grid, opacity: 0.6 }} content={(p) => <Tip {...p} />} />
        <Bar name="CA HT / mois" dataKey="caHT" radius={HBAR_RADIUS} maxBarSize={22}>
          {rows.map((r) => (
            <Cell key={r.key} fill={gradientFill(gradientId("profile", r.key))} />
          ))}
          <LabelList dataKey="caHT" position="right" formatter={(v: unknown) => eur.format(Number(v))} style={{ fontSize: 12, fill: c.text }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ─── Par partenaire : CA apporté, une seule série ───────────────────────── */

export function PartnerChart({ data }: { data: PartnerStat[] }) {
  const c = useChartColors();
  const rows = data.slice(0, 8);
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, rows.length * 40 + 24)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 72, left: 8, bottom: 4 }} barCategoryGap="30%">
        <Gradients horizontal entries={[{ id: gradientId("partner", 0), color: c.series[0] }]} />
        <CartesianGrid {...gridProps(c, true)} />
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12, fill: c.text }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: c.grid, opacity: 0.6 }} content={(p) => <Tip {...p} />} />
        <Bar name="CA HT / mois apporté" dataKey="caHT" fill={gradientFill(gradientId("partner", 0))} radius={HBAR_RADIUS} maxBarSize={22}>
          <LabelList dataKey="caHT" position="right" formatter={(v: unknown) => eur.format(Number(v))} style={{ fontSize: 12, fill: c.text }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ─── Impayés par ancienneté : quatre paliers ordonnés, une seule teinte ─── */

export function AgingChart({ data }: { data: Bucket[] }) {
  const c = useChartColors();
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 20, right: 12, left: 0, bottom: 0 }} barCategoryGap="35%">
        <Gradients entries={[{ id: gradientId("aging", 0), color: c.series[0] }]} />
        <CartesianGrid {...gridProps(c)} />
        <XAxis dataKey="label" tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} />
        <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} tickFormatter={compactEur} width={64} />
        <Tooltip cursor={{ fill: c.grid, opacity: 0.6 }} content={(p) => <Tip {...p} />} />
        <Bar name="Reste dû HT" dataKey="caHT" fill={gradientFill(gradientId("aging", 0))} radius={BAR_RADIUS} maxBarSize={24}>
          <LabelList dataKey="count" position="top" formatter={(v: unknown) => (Number(v) ? `${v} fact.` : "")} style={{ fontSize: 11, fill: c.textMuted }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ─── Part-à-tout à 2-4 segments : une barre empilée, pas un camembert ───── */

export function ShareBar({
  data,
  valueKey = "caHT",
  unit = "eur",
  colors,
}: {
  data: Bucket[];
  valueKey?: "caHT" | "count";
  unit?: "eur" | "int";
  /** Couleurs CSS imposées (ex. nuances d'une même teinte) ; sinon la palette dans l'ordre. */
  colors?: string[];
}) {
  const c = useChartColors();
  const colorOf = (i: number) => colors?.[i] ?? c.series[i % c.series.length];
  const total = data.reduce((s, b) => s + b[valueKey], 0);
  if (!total) return <p className="an-empty">Rien à répartir.</p>;
  const fmt = (v: number) => (unit === "eur" ? eur.format(v) : String(v));
  return (
    <div className="an-share">
      <div className="an-share__bar" role="img" aria-label={data.map((b) => `${b.label} : ${fmt(b[valueKey])}`).join(", ")}>
        {data.map((b, i) => (
          <span
            key={b.key}
            className="an-share__seg"
            style={{ width: `${(b[valueKey] / total) * 100}%`, background: colorOf(i) }}
            title={`${b.label} · ${fmt(b[valueKey])}`}
          />
        ))}
      </div>
      <ul className="an-share__legend">
        {data.map((b, i) => (
          <li key={b.key}>
            <span className="an-share__swatch" style={{ background: colorOf(i) }} />
            <span className="an-share__value">{fmt(b[valueKey])}</span>
            <span className="an-share__label">
              {b.label} · {Math.round((b[valueKey] / total) * 100)} %
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ─── Séries mensuelles génériques (comptes) ─────────────────────────────── */

export type Series = {
  key: string;
  label: string;
  kind?: "bar" | "line";
  /** Case de la palette (0 = --tim-chart-1) ; sinon l'ordre de déclaration. Pour garder la couleur d'une entité ailleurs dans l'écran. */
  slot?: number;
  /** Un gris plutôt qu'une couleur : « Autres » (other) ou « Sans catégorie » (muted). */
  tone?: "other" | "muted";
};

/**
 * Plusieurs comptes par mois sur un seul axe : barres (créés, résolus…) et
 * lignes. Couleur par ORDRE de déclaration des séries, fixe — jamais par rang.
 * `unit="eur"` pour des montants (axe et infobulle en euros).
 */
export function MonthlyChart({
  data,
  series,
  stacked = false,
  height = 240,
  unit = "int",
}: {
  /** Une valeur null laisse un trou (une courbe sans point ce mois-là). */
  data: ({ month: string } & Record<string, number | string | null>)[];
  series: Series[];
  stacked?: boolean;
  height?: number;
  unit?: "int" | "eur";
}) {
  const c = useChartColors();
  const rows = data.map((p) => ({ ...p, label: monthLabel(p.month), long: monthLabel(p.month, true) }));
  const colorOf = (s: Series, i: number) => (s.tone ? c[s.tone] : c.series[s.slot ?? i % c.series.length]);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={rows} margin={{ top: 12, right: 12, left: 0, bottom: 0 }} barCategoryGap="35%">
        <Gradients entries={series.map((s, i) => ({ id: gradientId("monthly", s.key), color: colorOf(s, i) }))} />
        <CartesianGrid {...gridProps(c)} />
        <XAxis dataKey="label" tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} />
        <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} allowDecimals={false} {...(unit === "eur" ? { tickFormatter: compactEur, width: 64 } : { width: 40 })} />
        <Tooltip cursor={{ fill: c.grid, opacity: 0.6 }} content={(p) => <Tip {...p} unit={unit} title={p.payload?.[0]?.payload?.long} />} />
        {series.length > 1 && <Legend {...legendProps(c)} />}
        {series.map((s, i) =>
          s.kind === "line" ? (
            <Line key={s.key} name={s.label} type="monotone" dataKey={s.key} stroke={colorOf(s, i)} strokeWidth={LINE_WIDTH} dot={lineDot(c, colorOf(s, i))} activeDot={lineActiveDot(c, colorOf(s, i))} />
          ) : (
            // Empilé : le dégradé n'a de sens que sur le segment du haut, les
            // autres gardent leur aplat — sinon la pile se lit comme des trous.
            <Bar
              key={s.key}
              name={s.label}
              dataKey={s.key}
              fill={stacked && i < series.length - 1 ? colorOf(s, i) : gradientFill(gradientId("monthly", s.key))}
              stackId={stacked ? "s" : undefined}
              // Empilé : un fin liseré du fond entre deux segments, pour que les couleurs ne se touchent pas.
              {...(stacked ? { stroke: c.surface, strokeWidth: 1.5 } : {})}
              radius={stacked && i < series.length - 1 ? 0 : BAR_RADIUS}
              maxBarSize={24}
            />
          ),
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/* ─── Pourcentage signé des infobulles ───────────────────────────────────── */

const pctText = (p: number) => `${p > 0 ? "+" : ""}${p.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} %`;

/* ─── Une année sur l'autre : une courbe par année, de janvier à décembre ─ */

function YearTip({
  active,
  label,
  payload,
  years,
  goodWhenUp,
}: {
  active?: boolean;
  label?: string | number;
  payload?: readonly { payload?: Record<string, number | string | null> }[];
  years: string[];
  goodWhenUp: boolean;
}) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const values = years.map((y) => ({ y, v: row[`y${y}`] as number | null })).filter((x) => x.v != null);
  const [prev, last] = values.slice(-2);
  const pct = values.length >= 2 && prev.v! > 0 ? ((last.v! - prev.v!) / prev.v!) * 100 : null;
  return (
    <div className="an-tip">
      <div className="an-tip__title">{String(label ?? "")}</div>
      {[...values].reverse().map((x) => (
        <div key={x.y} className="an-tip__row">
          <span className="an-tip__value">{eur.format(x.v!)}</span>
          <span className="an-tip__name">{x.y}</span>
        </div>
      ))}
      {pct != null && (
        <div className="an-tip__trend">
          <span className={`an-pct an-pct--${pct === 0 ? "flat" : pct > 0 === goodWhenUp ? "up" : "down"}`}>
            {pct > 0 ? "▲" : pct < 0 ? "▼" : "•"} {pctText(pct)} face à {prev.y}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Une courbe pleine par année, chacune sa couleur : on lit l'évolution mois
 * par mois, d'une courbe à l'autre. Une année s'arrête à son dernier mois
 * facturé.
 */
export function YearLinesChart({
  rows,
  years,
  height = 280,
  goodWhenUp = true,
}: {
  rows: Record<string, number | string | null>[];
  years: string[];
  height?: number;
  /** false : une hausse est une mauvaise nouvelle (des dépenses), l'écart passe au rouge. */
  goodWhenUp?: boolean;
}) {
  const c = useChartColors();
  // Une couleur FIXE par année (elle ne change pas quand l'année suivante arrive), en trait plein,
  // hors du bleu, du rouge et du vert réservés au CA, aux dépenses et au bénéfice. Trois années au
  // plus : au-delà, on ne lit plus rien.
  const shown = years.slice(-3);
  const colorOf = (y: string) => [c.series[0], c.series[1], c.series[2]][(((Number(y) - 2025) % 3) + 3) % 3];
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={rows} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid {...gridProps(c)} />
        <XAxis dataKey="label" tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} />
        <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={compactEur} width={64} />
        <Tooltip cursor={{ stroke: c.muted, strokeDasharray: "3 4" }} content={(p) => <YearTip active={p.active} label={p.label} payload={p.payload as never} years={shown} goodWhenUp={goodWhenUp} />} />
        <Legend {...legendProps(c)} />
        {shown.map((y) => (
          <Line key={y} name={y} type="monotone" dataKey={`y${y}`} stroke={colorOf(y)} strokeWidth={LINE_WIDTH} dot={lineDot(c, colorOf(y))} activeDot={lineActiveDot(c, colorOf(y))} />
        ))}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/* ─── Comptes par jour : une ligne par série (« AAAA-MM-JJ » de Paris) ───── */

const dayLabel = (day: string, long = false) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", long ? { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" });

export function DailyChart({ data, series, height = 240 }: { data: ({ day: string } & Record<string, number | string>)[]; series: Series[]; height?: number }) {
  const c = useChartColors();
  const rows = data.map((p) => ({ ...p, label: dayLabel(p.day), long: dayLabel(p.day, true) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={rows} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid {...gridProps(c)} />
        <XAxis dataKey="label" tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} minTickGap={16} />
        <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} allowDecimals={false} width={40} />
        <Tooltip cursor={{ stroke: c.grid }} content={(p) => <Tip {...p} unit="int" title={p.payload?.[0]?.payload?.long} />} />
        {series.length > 1 && <Legend {...legendProps(c)} />}
        {series.map((s, i) => {
          const color = c.series[s.slot ?? i % c.series.length];
          return <Line key={s.key} name={s.label} type="monotone" dataKey={s.key} stroke={color} strokeWidth={LINE_WIDTH} dot={false} activeDot={lineActiveDot(c, color)} />;
        })}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/* ─── Comptes par catégorie : barres horizontales, une seule teinte ──────── */

export function CountBars({ data, unit = "int", colorByKey }: { data: { key: string; label: string; count: number; color?: string }[]; unit?: "int" | "days"; colorByKey?: boolean }) {
  const c = useChartColors();
  const rows = data.filter((d) => d.count > 0);
  if (!rows.length) return <p className="an-empty">Rien sur cette période.</p>;
  const fmt = (v: unknown) => (unit === "days" ? `${Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} j` : Number(v).toLocaleString("fr-FR"));
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, rows.length * 36 + 24)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 56, left: 8, bottom: 4 }} barCategoryGap="30%">
        <Gradients
          horizontal
          entries={colorByKey ? rows.map((r) => ({ id: gradientId("count", r.key), color: r.color ?? c.series[0] })) : [{ id: gradientId("count", "all"), color: c.series[0] }]}
        />
        <CartesianGrid {...gridProps(c, true)} />
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" width={170} tick={{ fontSize: 12, fill: c.text }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: c.grid, opacity: 0.6 }} content={(p) => <Tip {...p} unit={unit} />} />
        <Bar name={unit === "days" ? "Jours" : "Nombre"} dataKey="count" fill={gradientFill(gradientId("count", "all"))} radius={HBAR_RADIUS} maxBarSize={20}>
          {colorByKey && rows.map((r) => <Cell key={r.key} fill={gradientFill(gradientId("count", r.key))} />)}
          <LabelList dataKey="count" position="right" formatter={fmt} style={{ fontSize: 12, fill: c.text }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ─── Entonnoir : « au moins jusqu'ici », avec le taux de passage ────────── */

export function FunnelChart({ steps }: { steps: FunnelStep[] }) {
  const max = Math.max(...steps.map((s) => s.reached), 1);
  return (
    <ol className="an-funnel">
      {steps.map((s, i) => (
        <li key={s.key} className="an-funnel__step" style={{ animationDelay: `${i * 60}ms` }}>
          <div className="an-funnel__head">
            <span className="an-funnel__label">
              <span className="an-funnel__dot" style={{ background: s.color }} />
              {s.label}
            </span>
            <span className="an-funnel__values">
              <strong>{s.reached}</strong>
              {s.fromPrevious != null && <span className="an-funnel__rate">{s.fromPrevious} % de l'étape précédente</span>}
              <span className="an-funnel__total">{s.fromStart} % du départ</span>
            </span>
          </div>
          <div className="an-funnel__track">
            {/* La couleur de l'étape (celle du Kanban), adoucie : un aplat plein serait trop lourd. */}
            <span
              className="an-funnel__bar"
              style={{ width: `${(s.reached / max) * 100}%`, background: `color-mix(in srgb, ${s.color} 55%, var(--tim-white))` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ─── Flux entre étapes (Sankey) ─────────────────────────────────────────── */

/**
 * Chaque passage d'étape, d'où il part et où il va. Les nœuds portent la
 * couleur de leur étape (celle du Kanban) ; chaque flux prend la couleur de
 * l'étape d'où il part, adoucie, et s'accentue au survol. Les libellés se
 * placent à droite du nœud, ou à gauche quand on approche du bord.
 * Sous le dessin, la même information en liste : les passages les plus
 * fréquents, lisibles sans survol.
 */
export function FlowChart({ nodes, links, backward = 0 }: { nodes: FlowNode[]; links: FlowLink[]; backward?: number }) {
  const c = useChartColors();
  if (!links.length) return <p className="an-empty">Aucun passage d'étape enregistré sur cette période.</p>;
  const index = new Map(nodes.map((n, i) => [n.key, i]));
  const data = {
    nodes: nodes.map((n) => ({ name: n.label, color: n.color })),
    links: links
      .filter((l) => index.has(l.from) && index.has(l.to) && l.from !== l.to)
      .map((l) => ({ source: index.get(l.from)!, target: index.get(l.to)!, value: l.count })),
  };
  const labelOf = (key: string) => nodes.find((n) => n.key === key)?.label ?? key;
  const colorOf = (key: string) => nodes.find((n) => n.key === key)?.color ?? c.muted;
  return (
    <div className="an-flow">
      <ResponsiveContainer width="100%" height={Math.max(280, nodes.length * 46)}>
        <Sankey
          data={data}
          nodePadding={30}
          nodeWidth={12}
          iterations={48}
          margin={{ top: 16, right: 24, bottom: 16, left: 8 }}
          link={<FlowLinkShape />}
          node={<FlowNodeShape textColor={c.text} mutedColor={c.textMuted} />}
        >
          <Tooltip content={(p) => <FlowTip payload={p.payload as unknown as FlowTipPayload} />} />
        </Sankey>
      </ResponsiveContainer>
      <ol className="an-flow__list">
        {links.slice(0, 8).map((l) => (
          <li key={`${l.from}-${l.to}`}>
            <span className="an-flow__swatch" style={{ background: colorOf(l.from) }} />
            <span className="an-flow__path">
              {labelOf(l.from)} <span className="an-muted">→</span> {labelOf(l.to)}
            </span>
            <strong className="an-flow__count">{l.count}</strong>
          </li>
        ))}
      </ol>
      {backward > 0 && (
        <p className="an-flow__note an-muted">
          {backward} retour{backward > 1 ? "s" : ""} en arrière (une fiche redescendue d&apos;une étape) non tracé{backward > 1 ? "s" : ""} : le
          diagramme ne montre que les passages vers l&apos;avant.
        </p>
      )}
    </div>
  );
}

function FlowNodeShape(props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  containerWidth?: number;
  payload?: { name?: string; color?: string; value?: number };
  textColor: string;
  mutedColor: string;
}) {
  const { x = 0, y = 0, width = 0, height = 0, containerWidth = 0, payload, textColor, mutedColor } = props;
  // Près du bord droit, le libellé passe à gauche du nœud pour ne pas être coupé.
  const flip = containerWidth > 0 && x + width + 160 > containerWidth;
  const tx = flip ? x - 8 : x + width + 8;
  return (
    <g>
      <rect x={x} y={y} width={width} height={Math.max(height, 2)} rx={3} fill={payload?.color ?? "currentColor"} />
      <text x={tx} y={y + height / 2} dy={-2} fontSize={12} fontWeight={700} fill={textColor} textAnchor={flip ? "end" : "start"}>
        {payload?.name}
      </text>
      <text x={tx} y={y + height / 2} dy={12} fontSize={11} fill={mutedColor} textAnchor={flip ? "end" : "start"}>
        {payload?.value} fiche{(payload?.value ?? 0) > 1 ? "s" : ""}
      </text>
    </g>
  );
}

/** Un flux : la couleur de son étape de départ, adoucie ; pleine au survol. */
function FlowLinkShape(props: {
  sourceX?: number;
  sourceY?: number;
  sourceControlX?: number;
  targetX?: number;
  targetY?: number;
  targetControlX?: number;
  linkWidth?: number;
  payload?: { source?: { color?: string } };
}) {
  const [hover, setHover] = useState(false);
  const { sourceX = 0, sourceY = 0, sourceControlX = 0, targetX = 0, targetY = 0, targetControlX = 0, linkWidth = 0, payload } = props;
  const color = payload?.source?.color ?? "currentColor";
  return (
    <path
      d={`M${sourceX},${sourceY} C${sourceControlX},${sourceY} ${targetControlX},${targetY} ${targetX},${targetY}`}
      fill="none"
      stroke={color}
      strokeWidth={Math.max(linkWidth, 1.5)}
      strokeOpacity={hover ? 0.7 : 0.3}
      style={{ transition: "stroke-opacity 0.15s ease" }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    />
  );
}

type FlowTipPayload = readonly { payload?: { source?: { name?: string }; target?: { name?: string }; name?: string; value?: number } }[] | undefined;

function FlowTip({ payload }: { payload?: FlowTipPayload }) {
  const p = payload?.[0]?.payload;
  if (!p) return null;
  const isLink = p.source && p.target;
  return (
    <div className="an-tip">
      <div className="an-tip__title">{isLink ? `${p.source?.name} → ${p.target?.name}` : p.name}</div>
      <div className="an-tip__row">
        <span className="an-tip__value">{p.value}</span>
        <span className="an-tip__name">{isLink ? "passage" : "fiche"}{(p.value ?? 0) > 1 ? "s" : ""}</span>
      </div>
    </div>
  );
}

/* ─── Le résultat : ce qui entre, ce qui sort, ce qui reste ───────────────── */

export type ResultPoint = { label: string; ca: number; expenses: number | null; profit: number | null };

function ResultTip({ active, payload }: { active?: boolean; payload?: readonly { payload?: ResultPoint }[] }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  const margin = p.profit != null && p.ca > 0 ? (p.profit / p.ca) * 100 : null;
  return (
    <div className="an-tip">
      <div className="an-tip__title">{p.label}</div>
      <div className="an-tip__row">
        <span className="an-tip__value">{eur.format(p.ca)}</span>
        <span className="an-tip__name">Chiffre d'affaires</span>
      </div>
      {p.expenses != null ? (
        <>
          <div className="an-tip__row">
            <span className="an-tip__value">{eur.format(p.expenses)}</span>
            <span className="an-tip__name">Dépenses</span>
          </div>
          <div className="an-tip__row">
            <span className="an-tip__value">{eur.format(p.profit!)}</span>
            <span className="an-tip__name">Bénéfice</span>
          </div>
          {margin != null && (
            <div className="an-tip__trend">
              <span className={`an-pct an-pct--${margin > 0 ? "up" : margin < 0 ? "down" : "flat"}`}>marge {pctText(margin).replace("+", "")}</span>
            </div>
          )}
        </>
      ) : (
        <div className="an-tip__row">
          <span className="an-tip__name">Dépenses non connues (avant les relevés Pennylane)</span>
        </div>
      )}
    </div>
  );
}

/**
 * Comme un tableau de trésorerie (Agicap, Qonto) : deux barres par période —
 * ce qui est facturé en bleu, ce qui est dépensé en rouge — et le bénéfice en
 * courbe verte par-dessus, sur la même échelle en euros. La ligne du zéro
 * montre d'un coup les périodes à perte.
 */
export function ResultChart({ data, height = 300 }: { data: ResultPoint[]; height?: number }) {
  const c = useChartColors();
  const [red, blue, green] = [c.expense, c.revenue, c.profit];
  const withExpenses = data.some((d) => d.expenses != null);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 0 }} barGap={2} barCategoryGap="22%">
        <CartesianGrid {...gridProps(c)} />
        <XAxis dataKey="label" tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} />
        <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={compactEur} width={64} />
        <Tooltip cursor={{ fill: c.grid }} content={(p) => <ResultTip active={p.active} payload={p.payload as never} />} />
        {withExpenses && <Legend {...legendProps(c)} />}
        <ReferenceLine y={0} stroke={c.muted} />
        <Bar name="CA HT" dataKey="ca" fill={blue} radius={BAR_RADIUS} maxBarSize={28} />
        {withExpenses && <Bar name="Dépenses HT" dataKey="expenses" fill={red} radius={BAR_RADIUS} maxBarSize={28} />}
        {withExpenses && (
          <Line name="Bénéfice" type="monotone" dataKey="profit" stroke={green} strokeWidth={LINE_WIDTH} dot={lineDot(c, green)} activeDot={lineActiveDot(c, green)} />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/* ─── Seuil d'équilibre : moyennes glissantes des rentrées et des dépenses ── */

export type RollingChartPoint = { label: string; window: number; revenue: number; expenses: number; expensesCore: number };

function RollingTip({ active, payload }: { active?: boolean; payload?: readonly { payload?: RollingChartPoint }[] }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  const gap = p.revenue - p.expenses;
  return (
    <div className="an-tip">
      <div className="an-tip__title">
        {p.label} · moyenne sur {p.window} mois
      </div>
      <div className="an-tip__row">
        <span className="an-tip__value">{eur.format(p.revenue)}</span>
        <span className="an-tip__name">Rentrées / mois</span>
      </div>
      <div className="an-tip__row">
        <span className="an-tip__value">{eur.format(p.expenses)}</span>
        <span className="an-tip__name">Dépenses / mois</span>
      </div>
      {p.expensesCore !== p.expenses && (
        <div className="an-tip__row">
          <span className="an-tip__value">{eur.format(p.expensesCore)}</span>
          <span className="an-tip__name">hors dépenses ponctuelles</span>
        </div>
      )}
      <div className="an-tip__trend">
        <span className={`an-pct an-pct--${gap >= 0 ? "up" : "down"}`}>
          {gap >= 0 ? "▲ +" : "▼ "}
          {eur.format(gap)} / mois
        </span>
      </div>
    </div>
  );
}

/**
 * Des courbes lissées sur 12 mois glissants : les rentrées (bleu), les
 * dépenses (rouge) et les dépenses courantes, sans les ponctuelles
 * (turquoise). Là où le bleu passe au-dessus, TIM est à l'équilibre.
 */
export function RollingChart({ data, height = 240 }: { data: RollingChartPoint[]; height?: number }) {
  const c = useChartColors();
  // Trois choses, trois couleurs pleines : rentrées bleu, dépenses rouge, dépenses courantes turquoise.
  const [red, blue] = [c.expense, c.revenue];
  const withCore = data.some((d) => d.expensesCore !== d.expenses);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid {...gridProps(c)} />
        <XAxis dataKey="label" tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} />
        <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={compactEur} width={64} />
        <Tooltip cursor={{ stroke: c.muted, strokeDasharray: "3 4" }} content={(p) => <RollingTip active={p.active} payload={p.payload as never} />} />
        <Legend {...legendProps(c)} />
        <Line name="Rentrées moyennes HT / mois" type="monotone" dataKey="revenue" stroke={blue} strokeWidth={LINE_WIDTH} dot={lineDot(c, blue)} activeDot={lineActiveDot(c, blue)} />
        <Line name="Dépenses moyennes HT / mois" type="monotone" dataKey="expenses" stroke={red} strokeWidth={LINE_WIDTH} dot={lineDot(c, red)} activeDot={lineActiveDot(c, red)} />
        {withCore && (
          <Line name="Dépenses courantes HT (hors ponctuelles)" type="monotone" dataKey="expensesCore" stroke={red} strokeWidth={LINE_WIDTH} strokeDasharray="5 4" strokeOpacity={0.7} dot={lineDot(c, red)} activeDot={lineActiveDot(c, red)} />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
