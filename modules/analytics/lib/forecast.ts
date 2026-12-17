/**
 * Le prévisionnel (14/12/2026) : ce que TIM va facturer et dépenser les mois
 * qui viennent, scénario par scénario.
 *
 * Le point de départ se calcule seul, à partir des données réelles :
 *  - les recettes : les licences des clients gagnés (fiches), chacun à partir
 *    de son démarrage et jusqu'à sa résiliation ;
 *  - les essais et les signatures en cours, pondérés par une probabilité
 *    (réglable client par client dans chaque scénario) ;
 *  - les coûts : la moyenne mensuelle de chaque poste de dépenses Pennylane sur
 *    les 3 derniers mois complets, sans les dépenses ponctuelles.
 *
 * Un scénario y ajoute des hypothèses (un salaire, un coût, une recette, des
 * nouveaux clients par mois, un poste modifié ou supprimé), une trésorerie de
 * départ et un seuil d'alerte. Tout est HT, hors impôts.
 *
 * Pur, sans réseau ni base : l'écran (côté navigateur) recalcule à chaque
 * modification, les tests le vérifient ligne à ligne.
 */

/* ─── Mois ────────────────────────────────────────────────────────────────── */

/** « AAAA-MM » décalé de `n` mois. */
export function addMonths(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Le mois « AAAA-MM » d'une date (UTC). */
export const monthOf = (d: Date | string): string => {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, "0")}`;
};

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isMonth = (v: unknown): v is string => typeof v === "string" && MONTH_RE.test(v);

/** « déc. 2026 ». */
export const monthLabel = (k: string) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" });

const r2 = (n: number) => Math.round(n * 100) / 100;

/* ─── Le point de départ (calculé côté serveur) ───────────────────────────── */

/** Un client gagné : ses licences par mois, de son démarrage à sa résiliation. */
export type BaseClient = { id: string; name: string; mrr: number; start: string; end: string | null };

/** Un essai ou une signature en cours : ce qu'il rapportera s'il signe, et quand. */
export type BaseProspect = {
  id: string;
  name: string;
  mrr: number;
  status: "en-test" | "en-signature";
  /** Premier mois facturé s'il signe (le mois qui suit la fin de l'essai). */
  month: string;
  /** Fin de l'essai, si on la connaît (« AAAA-MM-JJ »). */
  trialEnd: string | null;
};

/** Un poste de dépenses : sa moyenne mensuelle sur la fenêtre. */
export type BaseCost = { poste: string; monthly: number };

/** Un mois écoulé, tel qu'il s'est passé (factures et relevés). null : inconnu (Pennylane n'a pas répondu) — jamais 0. */
export type ActualMonth = { month: string; revenue: number | null; costs: number | null };

export type ForecastBase = {
  /** Premier mois prévu : le mois en cours. */
  from: string;
  clients: BaseClient[];
  prospects: BaseProspect[];
  costs: BaseCost[];
  /** Les mois sur lesquels la moyenne des coûts est prise (« sept. – nov. 2026 »). */
  costWindow: string;
  actuals: ActualMonth[];
  notes: string[];
};

/** Probabilité par défaut d'une signature en cours (le client a dit oui). */
export const SIGNATURE_PROBABILITY = 90;

/* ─── Le scénario (enregistré) ────────────────────────────────────────────── */

export const LINE_KINDS = [
  { value: "salaire", label: "Salaire", side: "cout", hint: "Brut mensuel ; les charges patronales s'ajoutent." },
  { value: "cout", label: "Coût mensuel", side: "cout", hint: "Un abonnement, un loyer, un budget pub en plus." },
  { value: "cout-ponctuel", label: "Coût ponctuel", side: "cout", hint: "Une dépense une seule fois, le mois indiqué." },
  { value: "poste", label: "Modifier un poste", side: "cout", hint: "Le nouveau montant mensuel d'un poste existant (0 pour le supprimer)." },
  { value: "recette", label: "Recette mensuelle", side: "recette", hint: "Un contrat, une hausse de prix, un revenu récurrent." },
  { value: "recette-ponctuelle", label: "Recette ponctuelle", side: "recette", hint: "Une prestation, une subvention, une fois." },
  { value: "clients", label: "Nouveaux clients", side: "recette", hint: "Tant de clients signés chaque mois, à tant par mois chacun : ils s'additionnent." },
] as const;

export type LineKind = (typeof LINE_KINDS)[number]["value"];

export type ForecastLine = {
  id: string;
  kind: LineKind;
  label: string;
  /** €/mois HT (salaire : brut mensuel ; nouveaux clients : licences par client). */
  amount: number;
  /** Premier mois (« AAAA-MM »). */
  from: string;
  /** Dernier mois inclus ; vide = jusqu'au bout. */
  to: string | null;
  /** Nouveaux clients : combien par mois. */
  count?: number | null;
  /** Salaire : charges patronales en % du brut. */
  charges?: number | null;
  /** Modifier un poste : lequel. */
  poste?: string | null;
  /** Éteinte (16/12/2026) : gardée dans le scénario, mais ni comptée ni lue par les agents — pour voir son effet. */
  off?: boolean;
};

/** Un essai réglé à la main dans ce scénario. */
export type ProspectOverride = { client: string; probability: number; month: string };

export type ForecastScenario = {
  id?: number | string;
  name: string;
  notes?: string | null;
  /** 12, 18 ou 24 mois. */
  horizon: number;
  /** Probabilité par défaut qu'un essai signe (%). */
  trialProbability: number;
  /** Ce qu'il y a sur le compte au début du premier mois. */
  openingCash: number | null;
  /** Sous ce solde, l'écran alerte. */
  cashAlert: number | null;
  lines: ForecastLine[];
  prospects: ProspectOverride[];
  /** Le scénario que lisent les agents. */
  reference?: boolean;
};

export const HORIZONS = [12, 18, 24] as const;
export const DEFAULT_CHARGES = 45;
export const DEFAULT_TRIAL_PROBABILITY = 50;

export const emptyScenario = (name = "Prévisionnel 1"): ForecastScenario => ({
  name,
  notes: "",
  horizon: 12,
  trialProbability: DEFAULT_TRIAL_PROBABILITY,
  openingCash: null,
  cashAlert: null,
  lines: [],
  prospects: [],
});

const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : fallback;
};
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Les lignes lues en base (JSON), nettoyées : une ligne illisible est écartée, pas devinée. */
export function sanitizeLines(raw: unknown): ForecastLine[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set<string>(LINE_KINDS.map((k) => k.value));
  return raw.flatMap((l, i): ForecastLine[] => {
    if (!l || typeof l !== "object") return [];
    const o = l as Record<string, unknown>;
    if (!kinds.has(String(o.kind)) || !isMonth(o.from)) return [];
    const kind = o.kind as LineKind;
    return [
      {
        id: typeof o.id === "string" && o.id ? o.id : `l${i}`,
        kind,
        label: typeof o.label === "string" ? o.label.slice(0, 120) : "",
        amount: Math.max(0, num(o.amount)),
        from: o.from,
        to: isMonth(o.to) && o.to >= o.from ? o.to : null,
        ...(kind === "clients" ? { count: Math.max(0, num(o.count, 1)) } : {}),
        ...(kind === "salaire" ? { charges: clamp(num(o.charges, DEFAULT_CHARGES), 0, 100) } : {}),
        ...(kind === "poste" ? { poste: typeof o.poste === "string" ? o.poste : null } : {}),
        ...(o.off === true ? { off: true } : {}),
      },
    ];
  });
}

export function sanitizeProspects(raw: unknown): ProspectOverride[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((p): ProspectOverride[] => {
    if (!p || typeof p !== "object") return [];
    const o = p as Record<string, unknown>;
    if (o.client == null || !isMonth(o.month)) return [];
    return [{ client: String(o.client), probability: clamp(num(o.probability, DEFAULT_TRIAL_PROBABILITY), 0, 100), month: o.month }];
  });
}

/** Un document de la collection `forecasts`, ramené au scénario. */
export function scenarioFromDoc(doc: Record<string, unknown>): ForecastScenario {
  const horizon = num(doc.horizon, 12);
  return {
    id: doc.id as number | string | undefined,
    name: typeof doc.name === "string" && doc.name ? doc.name : "Sans nom",
    notes: typeof doc.notes === "string" ? doc.notes : "",
    horizon: (HORIZONS as readonly number[]).includes(horizon) ? horizon : 12,
    trialProbability: clamp(num(doc.trialProbability, DEFAULT_TRIAL_PROBABILITY), 0, 100),
    openingCash: doc.openingCash == null || doc.openingCash === "" ? null : num(doc.openingCash),
    cashAlert: doc.cashAlert == null || doc.cashAlert === "" ? null : num(doc.cashAlert),
    lines: sanitizeLines(doc.lines),
    prospects: sanitizeProspects(doc.prospects),
    reference: doc.reference === true,
  };
}

/* ─── Le calcul ───────────────────────────────────────────────────────────── */

/** Une ligne du tableau : un libellé et un montant par mois. */
export type ForecastRow = { key: string; label: string; values: number[]; total: number; hint?: string };

export type ForecastResult = {
  months: string[];
  revenue: ForecastRow[];
  costs: ForecastRow[];
  revenueTotal: number[];
  costsTotal: number[];
  result: number[];
  cumulative: number[];
  /** null sans trésorerie de départ. */
  cash: number[] | null;
  totals: { revenue: number; costs: number; result: number };
  /** Premier mois au résultat positif (et qui le reste), null si jamais. */
  breakEven: string | null;
  /** Le solde le plus bas, et quand. */
  minCash: { month: string; value: number } | null;
  /** Premier mois sous le seuil d'alerte. */
  alertMonth: string | null;
  /** Les essais tels que comptés (probabilité et mois retenus). */
  prospects: (BaseProspect & { probability: number; signMonth: string; overridden: boolean })[];
};

const inRange = (m: string, from: string, to: string | null) => m >= from && (to == null || m <= to);

/** Ce qu'une ligne coûte ou rapporte au mois `m` (`index` : rang du mois dans la projection). */
export function lineValue(l: ForecastLine, m: string): number {
  switch (l.kind) {
    case "salaire":
      return inRange(m, l.from, l.to) ? l.amount * (1 + (l.charges ?? DEFAULT_CHARGES) / 100) : 0;
    case "cout":
    case "recette":
      return inRange(m, l.from, l.to) ? l.amount : 0;
    case "cout-ponctuel":
    case "recette-ponctuelle":
      return m === l.from ? l.amount : 0;
    case "clients": {
      // Les clients signés s'additionnent : le 3e mois, 3 vagues facturent. Après `to`, on n'en signe plus, ceux signés restent.
      if (m < l.from) return 0;
      const last = l.to != null && m > l.to ? l.to : m;
      const waves = monthsBetween(l.from, last) + 1;
      return waves * (l.count ?? 1) * l.amount;
    }
    case "poste":
      return 0; // traité avec les coûts de base
  }
}

/** Nombre de mois de `a` à `b` (b ≥ a). */
export function monthsBetween(a: string, b: string): number {
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
}

const LINE_SIDE = new Map<string, "cout" | "recette">(LINE_KINDS.map((k) => [k.value, k.side]));
const kindLabel = (k: LineKind) => LINE_KINDS.find((x) => x.value === k)?.label ?? k;

export function computeForecast(base: ForecastBase, scenario: ForecastScenario): ForecastResult {
  // Une hypothèse éteinte ne compte pas : le calcul la voit comme absente.
  const s = { ...scenario, lines: scenario.lines.filter((l) => !l.off) };
  const months = Array.from({ length: s.horizon }, (_, i) => addMonths(base.from, i));
  const row = (key: string, label: string, f: (m: string) => number, hint?: string): ForecastRow => {
    const values = months.map((m) => r2(f(m)));
    return { key, label, values, total: r2(values.reduce((a, b) => a + b, 0)), ...(hint ? { hint } : {}) };
  };

  /* Recettes */
  const signed = row("clients", "Clients gagnés (licences)", (m) => base.clients.filter((c) => inRange(m, c.start, c.end)).reduce((a, c) => a + c.mrr, 0), `${base.clients.length} clients sous contrat`);
  const overrides = new Map(s.prospects.map((p) => [p.client, p]));
  const prospects = base.prospects.map((p) => {
    const o = overrides.get(p.id);
    const probability = o?.probability ?? (p.status === "en-signature" ? SIGNATURE_PROBABILITY : s.trialProbability);
    const signMonth = o?.month ?? (p.month < base.from ? base.from : p.month);
    return { ...p, probability, signMonth, overridden: !!o };
  });
  const trials = row("essais", "Essais et signatures (pondérés)", (m) => prospects.reduce((a, p) => a + (m >= p.signMonth ? (p.mrr * p.probability) / 100 : 0), 0), `${prospects.length} en cours`);
  const revenueLines = s.lines.filter((l) => LINE_SIDE.get(l.kind) === "recette").map((l) => row(l.id, l.label || kindLabel(l.kind), (m) => lineValue(l, m)));
  const revenue = [signed, ...(prospects.length ? [trials] : []), ...revenueLines];

  /* Coûts : les postes de base, modifiés par les lignes « poste », puis les lignes de coût */
  const posteLines = s.lines.filter((l) => l.kind === "poste" && l.poste);
  const posteAt = (poste: string, monthly: number, m: string) => {
    // La dernière ligne qui couvre le mois l'emporte (on peut enchaîner « −50 % en mars », « 0 en juin »).
    const hit = posteLines.filter((l) => l.poste === poste && inRange(m, l.from, l.to)).at(-1);
    return hit ? hit.amount : monthly;
  };
  const knownPostes = new Set(base.costs.map((c) => c.poste));
  const baseRows = base.costs.map((c) => row(`poste:${c.poste}`, c.poste, (m) => posteAt(c.poste, c.monthly, m)));
  // Un poste « modifié » qui n'existe pas encore dans les dépenses : on le crée.
  const newPostes = [...new Set(posteLines.map((l) => l.poste!).filter((p) => !knownPostes.has(p)))].map((p) => row(`poste:${p}`, p, (m) => posteAt(p, 0, m)));
  const costLines = s.lines.filter((l) => LINE_SIDE.get(l.kind) === "cout" && l.kind !== "poste").map((l) => row(l.id, l.label || kindLabel(l.kind), (m) => lineValue(l, m), l.kind === "salaire" ? `charges ${l.charges ?? DEFAULT_CHARGES} % incluses` : undefined));
  const costs = [...baseRows, ...newPostes, ...costLines].filter((r) => r.values.some((v) => v !== 0) || r.key.startsWith("poste:"));

  const sum = (rows: ForecastRow[]) => months.map((_, i) => r2(rows.reduce((a, r) => a + r.values[i], 0)));
  const revenueTotal = sum(revenue);
  const costsTotal = sum(costs);
  const result = months.map((_, i) => r2(revenueTotal[i] - costsTotal[i]));
  const cumulative: number[] = [];
  result.reduce((acc, v, i) => ((cumulative[i] = r2(acc + v)), acc + v), 0);
  const cash = s.openingCash == null ? null : cumulative.map((c) => r2(s.openingCash! + c));

  // L'équilibre : le premier mois positif à partir duquel tous les suivants le sont aussi.
  let breakEven: string | null = null;
  for (let i = result.length - 1; i >= 0 && result[i] >= 0; i--) breakEven = months[i];

  let minCash: ForecastResult["minCash"] = null;
  let alertMonth: string | null = null;
  if (cash) {
    cash.forEach((v, i) => {
      if (!minCash || v < minCash.value) minCash = { month: months[i], value: v };
      if (alertMonth == null && s.cashAlert != null && v < s.cashAlert) alertMonth = months[i];
    });
  }

  return {
    months,
    revenue,
    costs,
    revenueTotal,
    costsTotal,
    result,
    cumulative,
    cash,
    totals: { revenue: r2(revenueTotal.reduce((a, b) => a + b, 0)), costs: r2(costsTotal.reduce((a, b) => a + b, 0)), result: r2(result.reduce((a, b) => a + b, 0)) },
    breakEven,
    minCash,
    alertMonth,
    prospects,
  };
}

/* ─── D'où vient le résultat ──────────────────────────────────────────────── */

export type CascadeStep = { key: string; label: string; value: number };

/**
 * Le résultat de l'horizon décomposé, pour la cascade de l'écran : ce que rapportent les clients sous contrat, les
 * essais, les recettes ajoutées ; ce que coûtent les dépenses de départ et les coûts ajoutés. Les étapes s'additionnent
 * jusqu'au résultat cumulé ; une étape nulle est omise (sauf les clients et les dépenses de départ). Pure.
 */
export function cascadeSteps(r: ForecastResult): CascadeStep[] {
  const total = (rows: ForecastRow[]) => r2(rows.reduce((a, x) => a + x.total, 0));
  const signed = r.revenue.filter((x) => x.key === "clients");
  const trials = r.revenue.filter((x) => x.key === "essais");
  const addedRevenue = r.revenue.filter((x) => x.key !== "clients" && x.key !== "essais");
  const postes = r.costs.filter((x) => x.key.startsWith("poste:"));
  const addedCosts = r.costs.filter((x) => !x.key.startsWith("poste:"));
  return [
    { key: "clients", label: "Clients sous contrat", value: total(signed) },
    { key: "essais", label: "Essais", value: total(trials) },
    { key: "recettes", label: "Recettes ajoutées", value: total(addedRevenue) },
    { key: "postes", label: "Dépenses actuelles", value: 0 - total(postes) || 0 },
    { key: "couts", label: "Coûts ajoutés", value: 0 - total(addedCosts) || 0 },
  ].filter((x) => x.value !== 0 || x.key === "clients" || x.key === "postes");
}

/* ─── Pour les agents ─────────────────────────────────────────────────────── */

/**
 * Ce qu'on garde du scénario de référence quand on l'enregistre : les chiffres
 * par mois et les hypothèses, en clair. Les agents (Jordan, Mark…) le lisent
 * sans refaire le calcul ni relire Pennylane.
 */
export type ForecastSummary = {
  computedAt: string;
  months: { mois: string; recettes: number; couts: number; resultat: number; tresorerie: number | null }[];
  equilibre: string | null;
  tresorerieMin: { mois: string; montant: number } | null;
  hypotheses: string[];
};

const eur = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} €`;

export function describeLine(l: ForecastLine): string {
  const when = l.kind.endsWith("ponctuel") || l.kind.endsWith("ponctuelle") ? `en ${monthLabel(l.from)}` : `de ${monthLabel(l.from)}${l.to ? ` à ${monthLabel(l.to)}` : ""}`;
  const name = l.label || kindLabel(l.kind);
  switch (l.kind) {
    case "salaire":
      return `Salaire « ${name} » : ${eur(l.amount)} brut/mois + ${l.charges ?? DEFAULT_CHARGES} % de charges, ${when}`;
    case "clients":
      return `${l.count ?? 1} nouveau(x) client(s) par mois à ${eur(l.amount)}/mois chacun, ${when}`;
    case "poste":
      return `Poste « ${l.poste} » ramené à ${eur(l.amount)}/mois, ${when}`;
    default:
      return `${kindLabel(l.kind)} « ${name} » : ${eur(l.amount)}${l.kind === "cout" || l.kind === "recette" ? "/mois" : ""}, ${when}`;
  }
}

export function summarize(r: ForecastResult, s: ForecastScenario, now: Date): ForecastSummary {
  return {
    computedAt: now.toISOString(),
    months: r.months.map((m, i) => ({ mois: m, recettes: Math.round(r.revenueTotal[i]), couts: Math.round(r.costsTotal[i]), resultat: Math.round(r.result[i]), tresorerie: r.cash ? Math.round(r.cash[i]) : null })),
    equilibre: r.breakEven,
    tresorerieMin: r.minCash ? { mois: r.minCash.month, montant: Math.round(r.minCash.value) } : null,
    hypotheses: [
      `Essais comptés à ${s.trialProbability} % par défaut (signatures en cours à ${SIGNATURE_PROBABILITY} %)`,
      ...s.prospects.map((p) => {
        const name = r.prospects.find((x) => x.id === p.client)?.name ?? `fiche ${p.client}`;
        return `${name} : ${p.probability} % de chances, facturé à partir de ${monthLabel(p.month)}`;
      }),
      ...s.lines.filter((l) => !l.off).map(describeLine),
    ],
  };
}

/** Le bloc joint aux agents : le scénario de référence, en quelques lignes. Vide sans référence. */
export function forecastBlock(name: string | null, summary: ForecastSummary | null, savedAt: string | null): string {
  if (!name || !summary || !summary.months.length) return "";
  const first = summary.months[0];
  const last = summary.months.at(-1)!;
  const lines = [
    `Recettes prévues : ${eur(first.recettes)} en ${monthLabel(first.mois)}, ${eur(last.recettes)} en ${monthLabel(last.mois)} (HT/mois).`,
    `Coûts prévus : ${eur(first.couts)} en ${monthLabel(first.mois)}, ${eur(last.couts)} en ${monthLabel(last.mois)}.`,
    summary.equilibre ? `Équilibre (résultat mensuel positif durablement) : ${monthLabel(summary.equilibre)}.` : "Pas d'équilibre sur l'horizon du prévisionnel.",
    ...(summary.tresorerieMin ? [`Trésorerie au plus bas : ${eur(summary.tresorerieMin.montant)} en ${monthLabel(summary.tresorerieMin.mois)}.`] : []),
    ...(summary.hypotheses.length ? [`Hypothèses : ${summary.hypotheses.join(" ; ")}.`] : []),
  ];
  return `\n\nLE PRÉVISIONNEL DE RÉFÉRENCE DE LA DIRECTION (« ${name} »${savedAt ? `, enregistré le ${savedAt.slice(0, 10)}` : ""} — un objectif, pas un constat ; les chiffres réels font foi) :\n${lines.map((l) => `- ${l}`).join("\n")}`;
}
