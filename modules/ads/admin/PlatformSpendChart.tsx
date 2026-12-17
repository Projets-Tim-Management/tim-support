"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { platformLabel } from "@/modules/ads/lib/platforms";
import { BAR_RADIUS, axisStyle, compactEur, gridProps, legendProps, useChartColors } from "@/modules/analytics/admin/charts";

/**
 * Ce qu'on paie par jour, régie par régie (17/12/2026) : une barre par jour, empilée par régie. La couleur suit la
 * régie (même ordre fixe partout : Meta, Google Ads, ChatGPT Ads), jamais son rang sur la période.
 */

export const PLATFORM_ORDER = ["meta", "google", "chatgpt"] as const;

/** La couleur d'une régie : une case fixe de la palette, la même dans le graphique, le comparatif et les onglets. */
export const platformColor = (series: string[], key: string) =>
  series[Math.max(0, PLATFORM_ORDER.indexOf(key as (typeof PLATFORM_ORDER)[number]))] ?? series[0];

const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const dayLong = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
const name = (k: string) => (k === "meta" ? "Meta Ads" : platformLabel(k));

export function PlatformSpendChart({ data, platforms }: { data: ({ day: string } & Record<string, number | string>)[]; platforms: string[] }) {
  const c = useChartColors();
  const keys = PLATFORM_ORDER.filter((p) => platforms.includes(p));
  const rows = data.map((p) => ({ ...p, label: dayLabel(p.day), long: dayLong(p.day) }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={rows} margin={{ top: 12, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
        <CartesianGrid {...gridProps(c)} />
        <XAxis dataKey="label" tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} width={52} tickFormatter={compactEur} />
        <Tooltip
          cursor={{ fill: c.grid, opacity: 0.6 }}
          content={({ active, payload }) => {
            const p = payload?.[0]?.payload as ({ long: string } & Record<string, number | string>) | undefined;
            if (!active || !p) return null;
            const total = keys.reduce((s, k) => s + (Number(p[k]) || 0), 0);
            return (
              <div className="an-tip">
                <div className="an-tip__title">{p.long}</div>
                {keys.map((k) => (
                  <div key={k} className="an-tip__row">
                    <span className="an-tip__key" style={{ background: platformColor(c.series, k) }} />
                    <span className="an-tip__value">{eur(Number(p[k]) || 0)}</span>
                    <span className="an-tip__name">{name(k)}</span>
                  </div>
                ))}
                <div className="an-tip__row an-tip__row--total">
                  <span className="an-tip__value">{eur(total)}</span>
                  <span className="an-tip__name">Total du jour</span>
                </div>
              </div>
            );
          }}
        />
        <Legend {...legendProps(c)} formatter={(v: string) => name(v)} />
        {keys.map((k, i) => (
          <Bar
            key={k}
            dataKey={k}
            name={k}
            stackId="spend"
            fill={platformColor(c.series, k)}
            radius={i === keys.length - 1 ? BAR_RADIUS : 0}
            maxBarSize={26}
            stroke={c.surface}
            strokeWidth={1}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
