/**
 * Campagne › Résultats (17/12/2026) : les chiffres jour par jour et, surtout, QUEL VISUEL produit QUEL résultat.
 *
 * Les lignes « annonce » de `ad-metrics-daily` (écrites par la synchro) sont rattachées à leur visuel par la
 * publication de la campagne : `publication.ads` garde, pour chaque publicité créée chez Meta, sa clé
 * « idDeLaCréa:nature:ensemble ». Un visuel publié en plusieurs ensembles ou natures additionne ses publicités. Une
 * publicité inconnue de la publication (créée ailleurs) reste à part, sous son nom chez la régie.
 *
 * Les taux (taux de clic, coût par clic, coût par demande) se calculent sur les sommes, jamais en moyennant des taux
 * quotidiens. « Demandes » : les formulaires du site rattachés à la publicité (calculés chez nous, lib/site-leads) —
 * c'est ce qui compte, pas les leads déclarés par Meta.
 *
 * Pur.
 */

export type MetricRow = {
  day: string;
  externalId: string;
  name?: string | null;
  spend?: number | null;
  impressions?: number | null;
  clicks?: number | null;
  siteLeads?: number | null;
  qualifiedLeads?: number | null;
  won?: number | null;
};

export type CreativeInfo = { id: number | string; hook?: string | null; angle?: string | null; status?: string | null; videoUrl?: string | null; imageUrl?: string | null };

export type Counts = { spend: number; impressions: number; clicks: number; siteLeads: number; qualifiedLeads: number; won: number };
export type Rates = { ctr: number | null; cpc: number | null; cpl: number | null; cpm: number | null };

export type VisualDay = { day: string } & Counts;
export type Visual = {
  key: string;
  label: string;
  creative: CreativeInfo | null;
  adIds: string[];
  days: VisualDay[];
};

export type CampaignData = {
  /** Tous les jours couverts, du plus ancien au plus récent, sans trou. */
  days: string[];
  visuals: Visual[];
};

export const METRICS = [
  { key: "spend", label: "Dépense", unit: "eur" },
  { key: "impressions", label: "Impressions", unit: "int" },
  { key: "clicks", label: "Clics", unit: "int" },
  { key: "ctr", label: "Taux de clic", unit: "pct" },
  { key: "cpc", label: "Coût par clic", unit: "eur2" },
  { key: "siteLeads", label: "Demandes", unit: "int" },
] as const;
export type MetricKey = (typeof METRICS)[number]["key"];

const ZERO: Counts = { spend: 0, impressions: 0, clicks: 0, siteLeads: 0, qualifiedLeads: 0, won: 0 };
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Les jours de `from` à `to` inclus (AAAA-MM-JJ). */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T12:00:00Z`), end = Date.parse(`${to}T12:00:00Z`); t <= end && out.length < 2000; t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** La publicité → la créa, d'après `publication.ads` (« 20:video:0 » → id de pub Meta). */
export function adToCreative(ads: Record<string, string> | null | undefined): Map<string, string> {
  const m = new Map<string, string>();
  for (const [key, adId] of Object.entries(ads ?? {})) if (adId) m.set(String(adId), key.split(":")[0]);
  return m;
}

export function addCounts(a: Counts, b: { [K in keyof Counts]?: number | null }): Counts {
  return {
    spend: a.spend + num(b.spend),
    impressions: a.impressions + num(b.impressions),
    clicks: a.clicks + num(b.clicks),
    siteLeads: a.siteLeads + num(b.siteLeads),
    qualifiedLeads: a.qualifiedLeads + num(b.qualifiedLeads),
    won: a.won + num(b.won),
  };
}

export function ratesOf(c: Counts): Rates {
  return {
    ctr: c.impressions > 0 ? c.clicks / c.impressions : null,
    cpc: c.clicks > 0 ? c.spend / c.clicks : null,
    cpl: c.siteLeads > 0 ? c.spend / c.siteLeads : null,
    cpm: c.impressions > 0 ? (c.spend / c.impressions) * 1000 : null,
  };
}

/** La valeur d'une métrique pour des comptes (un jour, une période). Null : non calculable (pas d'impression…). */
export function metricOf(c: Counts, key: MetricKey): number | null {
  if (key === "ctr") return ratesOf(c).ctr;
  if (key === "cpc") return ratesOf(c).cpc;
  return c[key];
}

/** Regroupe les lignes « annonce » par visuel, jour par jour, sur toute la période couverte. */
export function buildCampaignData(rows: MetricRow[], ads: Record<string, string> | null | undefined, creatives: CreativeInfo[], today: string): CampaignData {
  if (!rows.length) return { days: [], visuals: [] };
  const first = rows.reduce((m, r) => (r.day < m ? r.day : m), rows[0].day);
  const days = dayRange(first, today > first ? today : first);
  const toCrea = adToCreative(ads);
  const creaById = new Map(creatives.map((c) => [String(c.id), c]));

  const groups = new Map<string, { label: string; creative: CreativeInfo | null; adIds: Set<string>; byDay: Map<string, Counts> }>();
  for (const r of rows) {
    const creaId = toCrea.get(String(r.externalId));
    const key = creaId ? `crea:${creaId}` : `ad:${r.externalId}`;
    let g = groups.get(key);
    if (!g) {
      const creative = creaId ? (creaById.get(creaId) ?? { id: creaId }) : null;
      g = { label: creaId ? `C${creaId}` : r.name?.trim() || `Pub ${r.externalId}`, creative, adIds: new Set(), byDay: new Map() };
      groups.set(key, g);
    }
    g.adIds.add(String(r.externalId));
    g.byDay.set(r.day, addCounts(g.byDay.get(r.day) ?? ZERO, r));
  }

  const visuals: Visual[] = [...groups.entries()].map(([key, g]) => ({
    key,
    label: g.label,
    creative: g.creative,
    adIds: [...g.adIds],
    days: days.map((day) => ({ day, ...(g.byDay.get(day) ?? ZERO) })),
  }));
  // Le plus gros dépensier d'abord : l'ordre (et donc la couleur) ne change pas avec la période choisie.
  visuals.sort((a, b) => total(b.days).spend - total(a.days).spend || a.label.localeCompare(b.label));
  return { days, visuals };
}

export const total = (days: Counts[]): Counts => days.reduce((a, d) => addCounts(a, d), ZERO);

/** Les jours de la période : les `n` derniers (null : tout). */
export const lastDays = (days: string[], n: number | null): string[] => (n == null ? days : days.slice(-n));

export type VisualSummary = {
  key: string;
  label: string;
  creative: CreativeInfo | null;
  counts: Counts;
  rates: Rates;
  spendShare: number;
  clickShare: number;
  /** Ce en quoi il est le meilleur de la campagne (avec assez de volume pour le dire). */
  badges: string[];
  /** Un jour au moins dans la période. */
  active: boolean;
};

/** Seuil sous lequel un taux n'est pas comparé : trop peu d'impressions ou de clics pour qu'il veuille dire quelque chose. */
export const MIN_IMPRESSIONS = 500;
export const MIN_CLICKS = 30;

/** Le classement des visuels sur une période, avec ce que chacun fait de mieux. */
export function summarizeVisuals(data: CampaignData, period: string[]): { visuals: VisualSummary[]; campaign: Counts } {
  const inPeriod = new Set(period);
  const list = data.visuals.map((v) => {
    const days = v.days.filter((d) => inPeriod.has(d.day));
    const counts = total(days);
    return { v, counts, active: days.some((d) => d.impressions > 0 || d.spend > 0) };
  });
  const campaign = total(list.map((x) => x.counts));
  const eligibleRate = list.filter((x) => x.counts.impressions >= MIN_IMPRESSIONS);
  const eligibleCpc = list.filter((x) => x.counts.clicks >= MIN_CLICKS);
  const best = <T,>(xs: T[], score: (x: T) => number | null, dir: 1 | -1) => {
    const scored = xs.map((x) => ({ x, s: score(x) })).filter((e): e is { x: T; s: number } => e.s != null);
    if (scored.length < 2) return null;
    return scored.reduce((a, b) => (dir * b.s > dir * a.s ? b : a)).x;
  };
  const topCtr = best(eligibleRate, (x) => ratesOf(x.counts).ctr, 1);
  const topCpc = best(eligibleCpc, (x) => ratesOf(x.counts).cpc, -1);
  const topLeads = best(
    list.filter((x) => x.counts.siteLeads > 0),
    (x) => x.counts.siteLeads,
    1,
  );
  const onlyLeads = list.filter((x) => x.counts.siteLeads > 0);

  const visuals = list.map(({ v, counts, active }) => {
    const badges: string[] = [];
    if (topLeads?.v === v || (onlyLeads.length === 1 && onlyLeads[0].v === v)) badges.push("Le plus de demandes");
    if (topCtr?.v === v) badges.push("Meilleur taux de clic");
    if (topCpc?.v === v) badges.push("Clic le moins cher");
    return {
      key: v.key,
      label: v.label,
      creative: v.creative,
      counts: { ...counts, spend: r2(counts.spend) },
      rates: ratesOf(counts),
      spendShare: campaign.spend > 0 ? counts.spend / campaign.spend : 0,
      clickShare: campaign.clicks > 0 ? counts.clicks / campaign.clicks : 0,
      badges,
      active,
    };
  });
  return { visuals, campaign: { ...campaign, spend: r2(campaign.spend) } };
}

/**
 * Sous ces volumes, le taux d'un visuel sur UN jour n'est pas tracé : 1 clic sur 1 impression ferait un pic à 100 %
 * qui écrase la courbe et ne dit rien.
 */
export const DAY_MIN_IMPRESSIONS = 50;
export const DAY_MIN_CLICKS = 5;

/** La valeur du jour d'un visuel, ou null si le volume du jour est trop faible pour un taux. */
export function dayMetric(c: Counts, key: MetricKey): number | null {
  if (key === "ctr" && c.impressions < DAY_MIN_IMPRESSIONS) return null;
  if (key === "cpc" && c.clicks < DAY_MIN_CLICKS) return null;
  return metricOf(c, key);
}

/** La série d'une métrique : une valeur par jour pour la campagne et pour chaque visuel. */
export function metricSeries(data: CampaignData, period: string[], key: MetricKey): ({ day: string; campaign: number | null } & Record<string, number | null | string>)[] {
  const idx = new Map(data.days.map((d, i) => [d, i]));
  return period.map((day) => {
    const i = idx.get(day)!;
    const row: { day: string; campaign: number | null } & Record<string, number | null | string> = { day, campaign: null };
    let all: Counts = ZERO;
    for (const v of data.visuals) {
      const d = v.days[i];
      all = addCounts(all, d);
      row[v.key] = dayMetric(d, key);
    }
    row.campaign = metricOf(all, key);
    return row;
  });
}

/** Le résumé en une phrase : quel visuel porte la campagne sur la période. */
export function verdict(visuals: VisualSummary[]): string | null {
  const active = visuals.filter((v) => v.counts.spend > 0);
  if (!active.length) return null;
  const top = [...active].sort((a, b) => b.counts.spend - a.counts.spend)[0];
  const share = Math.round(top.spendShare * 100);
  const leads = visuals.filter((v) => v.counts.siteLeads > 0);
  const leadPart = leads.length
    ? ` Les demandes viennent de ${leads.map((v) => `${v.label} (${v.counts.siteLeads})`).join(", ")}.`
    : " Aucune demande du site rattachée à un visuel sur la période.";
  const ctr = top.rates.ctr != null ? `, ${(top.rates.ctr * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} % de clics` : "";
  return `${top.label} porte ${share} % de la dépense${ctr}.${leadPart}`;
}
