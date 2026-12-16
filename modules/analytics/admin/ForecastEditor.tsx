"use client";

import { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Icons } from "@/admin/dashboard/icons";
import { axisStyle, BAR_RADIUS, compactEur, gridProps, legendProps, LINE_WIDTH, lineActiveDot, lineDot, Tip, useChartColors } from "@/modules/analytics/admin/charts";
import { Card, clientHref, eur0, Tile } from "@/modules/analytics/admin/ui";
import {
  computeForecast,
  DEFAULT_CHARGES,
  emptyScenario,
  HORIZONS,
  LINE_KINDS,
  monthLabel,
  SIGNATURE_PROBABILITY,
  summarize,
  type ForecastBase,
  type ForecastLine,
  type ForecastResult,
  type ForecastScenario,
  type LineKind,
} from "@/modules/analytics/lib/forecast";

/**
 * L'éditeur du prévisionnel : les scénarios en onglets, leurs réglages, les
 * hypothèses, les essais, les coûts de départ, puis le graphique et le
 * tableau mois par mois. Tout se recalcule dans le navigateur à chaque
 * modification ; « Enregistrer » écrit le scénario dans `forecasts`.
 */

type Saved = { scenario: ForecastScenario; savedJson: string | null };

const API = "/payload-api/forecasts";
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `l${Date.now()}${Math.random().toString(36).slice(2, 7)}`);
const toJson = (s: ForecastScenario) => JSON.stringify({ ...s, id: undefined });
const numOrNull = (v: string): number | null => (v.trim() === "" ? null : Number(v.replace(",", ".")));

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="fc-field">
      <span className="fc-field__label">{label}</span>
      {children}
      {hint && <span className="fc-field__hint">{hint}</span>}
    </label>
  );
}

export function ForecastEditor({ base, initial }: { base: ForecastBase; initial: ForecastScenario[] }) {
  const [items, setItems] = useState<Saved[]>(() => (initial.length ? initial.map((s) => ({ scenario: s, savedJson: toJson(s) })) : [{ scenario: emptyScenario(), savedJson: null }]));
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const current = items[Math.min(active, items.length - 1)];
  const s = current.scenario;
  const dirty = current.savedJson !== toJson(s);
  const result = useMemo(() => computeForecast(base, s), [base, s]);

  const update = (patch: Partial<ForecastScenario>) => {
    setMessage(null);
    setItems((prev) => prev.map((it, i) => (i === active ? { ...it, scenario: { ...it.scenario, ...patch } } : it)));
  };
  const setLine = (id: string, patch: Partial<ForecastLine>) => update({ lines: s.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const addLine = (kind: LineKind, extra: Partial<ForecastLine> = {}) =>
    update({
      lines: [
        ...s.lines,
        {
          id: newId(),
          kind,
          label: "",
          amount: 0,
          from: base.from,
          to: null,
          ...(kind === "clients" ? { count: 1 } : {}),
          ...(kind === "salaire" ? { charges: DEFAULT_CHARGES } : {}),
          ...extra,
        },
      ],
    });
  const removeLine = (id: string) => update({ lines: s.lines.filter((l) => l.id !== id) });

  const setProspect = (client: string, patch: { probability?: number; month?: string }) => {
    const p = result.prospects.find((x) => x.id === client)!;
    const rest = s.prospects.filter((x) => x.client !== client);
    update({ prospects: [...rest, { client, probability: patch.probability ?? p.probability, month: patch.month ?? p.signMonth }] });
  };
  const resetProspect = (client: string) => update({ prospects: s.prospects.filter((x) => x.client !== client) });

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const body = {
        name: s.name.trim() || "Sans nom",
        notes: s.notes ?? "",
        horizon: s.horizon,
        trialProbability: s.trialProbability,
        openingCash: s.openingCash,
        cashAlert: s.cashAlert,
        reference: !!s.reference,
        lines: s.lines,
        prospects: s.prospects,
        summary: summarize(result, s, new Date()),
      };
      const res = await fetch(s.id != null ? `${API}/${s.id}` : API, {
        method: s.id != null ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Enregistrement refusé (${res.status}).`);
      const json = (await res.json()) as { doc?: { id: number | string } };
      const saved: ForecastScenario = { ...s, name: body.name, id: json.doc?.id ?? s.id };
      setItems((prev) =>
        prev.map((it, i) => {
          if (i === active) return { scenario: saved, savedJson: toJson(saved) };
          // Une seule référence : le serveur retire la marque des autres, l'écran aussi.
          if (saved.reference && it.scenario.reference) {
            const other = { ...it.scenario, reference: false };
            return { scenario: other, savedJson: it.savedJson == null ? null : toJson(other) };
          }
          return it;
        }),
      );
      setMessage({ tone: "ok", text: "Prévisionnel enregistré." });
    } catch (e) {
      setMessage({ tone: "bad", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function addScenario(copy: boolean) {
    const next: ForecastScenario = copy
      ? { ...s, id: undefined, name: `${s.name} (copie)`, reference: false, lines: s.lines.map((l) => ({ ...l, id: newId() })) }
      : emptyScenario(`Prévisionnel ${items.length + 1}`);
    setItems((prev) => [...prev, { scenario: next, savedJson: null }]);
    setActive(items.length);
    setConfirmDelete(false);
    setMessage(null);
  }

  async function remove() {
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    try {
      if (s.id != null) {
        const res = await fetch(`${API}/${s.id}`, { method: "DELETE", credentials: "include" });
        if (!res.ok) throw new Error(`Suppression refusée (${res.status}).`);
      }
      setItems((prev) => {
        const left = prev.filter((_, i) => i !== active);
        return left.length ? left : [{ scenario: emptyScenario(), savedJson: null }];
      });
      setActive(0);
      setMessage({ tone: "ok", text: "Prévisionnel supprimé." });
    } catch (e) {
      setMessage({ tone: "bad", text: (e as Error).message });
    } finally {
      setConfirmDelete(false);
      setBusy(false);
    }
  }

  const lastRevenue = result.revenueTotal.at(-1) ?? 0;
  const lastCosts = result.costsTotal.at(-1) ?? 0;

  return (
    <div className="fc">
      {base.notes.map((n) => (
        <p key={n} className="an-note">
          {n}
        </p>
      ))}

      {/* Les scénarios */}
      <div className="fc-bar">
        <div className="fc-tabs" role="tablist">
          {items.map((it, i) => (
            <button
              key={String(it.scenario.id ?? `new-${i}`)}
              type="button"
              role="tab"
              aria-selected={i === active}
              className={`fc-tab${i === active ? " fc-tab--on" : ""}`}
              onClick={() => {
                setActive(i);
                setConfirmDelete(false);
                setMessage(null);
              }}
            >
              {it.scenario.name || "Sans nom"}
              {it.scenario.reference && <span className="fc-tab__ref" title="Lu par les agents">réf.</span>}
              {it.savedJson !== toJson(it.scenario) && <span className="fc-tab__dot" title="Modifications non enregistrées" />}
            </button>
          ))}
          <button type="button" className="fc-tab fc-tab--add" onClick={() => addScenario(false)}>
            + Nouveau
          </button>
        </div>
        <div className="fc-actions">
          <button type="button" className="an-btn" onClick={() => addScenario(true)} disabled={busy}>
            Dupliquer
          </button>
          <button type="button" className={`an-btn${confirmDelete ? " fc-btn--danger" : ""}`} onClick={remove} disabled={busy}>
            {confirmDelete ? "Confirmer la suppression" : "Supprimer"}
          </button>
          <button type="button" className="an-btn fc-btn--primary" onClick={save} disabled={busy || (!dirty && s.id != null)}>
            {busy ? "…" : s.id == null ? "Enregistrer" : dirty ? "Enregistrer les modifications" : "Enregistré"}
          </button>
        </div>
      </div>
      {message && <p className={`fc-msg fc-msg--${message.tone}`}>{message.text}</p>}

      {/* Les réglages */}
      <div className="fc-settings">
        <Field label="Nom">
          <input className="fc-input fc-input--wide" value={s.name} onChange={(e) => update({ name: e.target.value })} />
        </Field>
        <Field label="Horizon">
          <select className="fc-input" value={s.horizon} onChange={(e) => update({ horizon: Number(e.target.value) })}>
            {HORIZONS.map((h) => (
              <option key={h} value={h}>
                {h} mois
              </option>
            ))}
          </select>
        </Field>
        <Field label="Chance qu'un essai signe" hint={`Signature en cours : ${SIGNATURE_PROBABILITY} %`}>
          <span className="fc-unit">
            <input className="fc-input fc-input--num" type="number" min={0} max={100} step={5} value={s.trialProbability} onChange={(e) => update({ trialProbability: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} />%
          </span>
        </Field>
        <Field label="Trésorerie de départ" hint={`Sur le compte au 1er ${monthLabel(base.from)}`}>
          <span className="fc-unit">
            <input className="fc-input fc-input--num" type="number" step={100} value={s.openingCash ?? ""} placeholder="à saisir" onChange={(e) => update({ openingCash: numOrNull(e.target.value) })} />€
          </span>
        </Field>
        <Field label="Alerte sous">
          <span className="fc-unit">
            <input className="fc-input fc-input--num" type="number" step={100} value={s.cashAlert ?? ""} placeholder="aucune" onChange={(e) => update({ cashAlert: numOrNull(e.target.value) })} />€
          </span>
        </Field>
        <label className="fc-check">
          <input type="checkbox" checked={!!s.reference} onChange={(e) => update({ reference: e.target.checked })} />
          Prévisionnel de référence <span className="fc-field__hint">(lu par les agents)</span>
        </label>
      </div>

      {/* Les chiffres clés */}
      <div className="an-tiles">
        <Tile icon={Icons.euro()} label={`Recettes sur ${s.horizon} mois`} value={eur0(result.totals.revenue)} sub={`${eur0(result.revenueTotal[0] ?? 0)} → ${eur0(lastRevenue)} / mois`} />
        <Tile icon={Icons.coins()} label={`Coûts sur ${s.horizon} mois`} value={eur0(result.totals.costs)} sub={`${eur0(result.costsTotal[0] ?? 0)} → ${eur0(lastCosts)} / mois`} />
        <Tile icon={Icons.target()} label="Résultat cumulé" value={eur0(result.totals.result)} tone={result.totals.result >= 0 ? "ok" : "bad"} sub="recettes − coûts, HT" />
        <Tile icon={Icons.checkCircle()} label="Équilibre" value={result.breakEven ? monthLabel(result.breakEven) : "Pas sur l'horizon"} tone={result.breakEven ? "ok" : "warn"} sub="résultat mensuel positif, durablement" />
        <Tile
          icon={Icons.alert()}
          label="Trésorerie au plus bas"
          value={result.minCash ? eur0(result.minCash.value) : "—"}
          tone={result.alertMonth ? "bad" : result.minCash ? "ok" : undefined}
          sub={result.minCash ? (result.alertMonth ? `sous l'alerte dès ${monthLabel(result.alertMonth)}` : `en ${monthLabel(result.minCash.month)}`) : "saisissez la trésorerie de départ"}
        />
      </div>

      <div className="an-grid">
        <Card title="Recettes, coûts et trésorerie" sub={`Les 3 derniers mois réels (${base.costWindow}), puis le prévu`} wide>
          <ForecastChart base={base} result={result} />
        </Card>

        {items.length > 1 && (
          <Card title="Comparer les scénarios" sub={items.every((it) => it.scenario.openingCash != null) ? "Trésorerie prévue, mois par mois" : "Résultat cumulé, mois par mois (la trésorerie s'affiche quand chaque scénario a la sienne)"} wide>
            <CompareChart base={base} items={items.map((it) => it.scenario)} />
          </Card>
        )}

        <Card title="Hypothèses" sub="Ce que ce scénario ajoute ou change au point de départ" wide>
          <Hypotheses s={s} base={base} setLine={setLine} removeLine={removeLine} />
          <div className="fc-add">
            {LINE_KINDS.map((k) => (
              <button key={k.value} type="button" className="an-btn" title={k.hint} onClick={() => addLine(k.value, k.value === "poste" ? { poste: base.costs[0]?.poste ?? "" } : {})}>
                + {k.label}
              </button>
            ))}
          </div>
        </Card>

        <Card title="Essais et signatures en cours" sub="Ce qu'ils rapportent s'ils signent, pondéré par la chance qu'ils signent">
          {result.prospects.length === 0 ? (
            <p className="an-empty">Aucun essai ni signature en cours.</p>
          ) : (
            <div className="an-scroll">
              <table className="an-table fc-table">
                <thead>
                  <tr>
                    <th><span className="an-th">Client</span></th>
                    <th className="an-num"><span className="an-th">Licences</span></th>
                    <th className="an-num"><span className="an-th">Chance</span></th>
                    <th><span className="an-th">Facturé dès</span></th>
                    <th className="an-num"><span className="an-th">Compté</span></th>
                  </tr>
                </thead>
                <tbody>
                  {result.prospects.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <a href={clientHref(p.id)}>{p.name}</a>
                        <span className="fc-sub">{p.status === "en-signature" ? "en signature" : p.trialEnd ? `essai jusqu'au ${new Date(p.trialEnd).toLocaleDateString("fr-FR")}` : "en essai"}</span>
                      </td>
                      <td className="an-num">{eur0(p.mrr)}</td>
                      <td className="an-num">
                        <span className="fc-unit">
                          <input className="fc-input fc-input--pct" type="number" min={0} max={100} step={10} value={p.probability} onChange={(e) => setProspect(p.id, { probability: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} />%
                        </span>
                      </td>
                      <td>
                        <input className="fc-input" type="month" value={p.signMonth} min={base.from} onChange={(e) => e.target.value && setProspect(p.id, { month: e.target.value })} />
                        {p.overridden && (
                          <button type="button" className="fc-link" onClick={() => resetProspect(p.id)} title="Revenir au calcul par défaut">
                            réinitialiser
                          </button>
                        )}
                      </td>
                      <td className="an-num">{eur0((p.mrr * p.probability) / 100)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Coûts de départ" sub={`Moyenne par mois des dépenses Pennylane, ${base.costWindow} (HT, hors impôts et dépenses ponctuelles)`}>
          {base.costs.length === 0 ? (
            <p className="an-empty">Aucune dépense lue.</p>
          ) : (
            <div className="an-scroll">
              <table className="an-table fc-table">
                <tbody>
                  {base.costs.map((c) => {
                    const changed = s.lines.some((l) => l.kind === "poste" && l.poste === c.poste);
                    return (
                      <tr key={c.poste}>
                        <td>
                          {c.poste}
                          {changed && <span className="fc-sub">modifié dans les hypothèses</span>}
                        </td>
                        <td className="an-num">{eur0(c.monthly)}</td>
                        <td className="an-num fc-row-actions">
                          <button type="button" className="fc-link" onClick={() => addLine("poste", { poste: c.poste, amount: c.monthly, label: "" })}>
                            modifier
                          </button>
                          <button type="button" className="fc-link" onClick={() => addLine("poste", { poste: c.poste, amount: 0, label: "" })}>
                            supprimer
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="an-total">
                    <td>Total</td>
                    <td className="an-num">{eur0(base.costs.reduce((a, c) => a + c.monthly, 0))}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Mois par mois" sub="HT, hors impôts et TVA. Les mois grisés sont réels." wide>
          <MonthTable base={base} result={result} />
        </Card>
      </div>

      <label className="fc-notes">
        <span className="fc-field__label">Notes sur ce scénario</span>
        <textarea className="fc-input" rows={3} value={s.notes ?? ""} onChange={(e) => update({ notes: e.target.value })} placeholder="Ce que ce scénario suppose, ce qu'il faut surveiller…" />
      </label>
    </div>
  );
}

/* ─── Hypothèses ──────────────────────────────────────────────────────────── */

function Hypotheses({ s, base, setLine, removeLine }: { s: ForecastScenario; base: ForecastBase; setLine: (id: string, p: Partial<ForecastLine>) => void; removeLine: (id: string) => void }) {
  if (!s.lines.length) return <p className="fc-empty">Aucune hypothèse : le scénario suit le point de départ. Ajoutez un salaire, un coût, des nouveaux clients…</p>;
  const postes = base.costs.map((c) => c.poste);
  return (
    <div className="fc-lines">
      {s.lines.map((l) => {
        const kind = LINE_KINDS.find((k) => k.value === l.kind)!;
        const oneOff = l.kind === "cout-ponctuel" || l.kind === "recette-ponctuelle";
        return (
          <div key={l.id} className={`fc-line fc-line--${kind.side}`}>
            <span className="fc-line__kind" title={kind.hint}>
              {kind.label}
            </span>
            {l.kind === "poste" ? (
              <select className="fc-input fc-input--wide" value={l.poste ?? ""} onChange={(e) => setLine(l.id, { poste: e.target.value })}>
                {[...new Set([...postes, ...(l.poste ? [l.poste] : [])])].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            ) : (
              <input className="fc-input fc-input--wide" value={l.label} placeholder={l.kind === "salaire" ? "Poste (ex. commercial)" : l.kind === "clients" ? "Ex. leads Google Ads" : "Libellé"} onChange={(e) => setLine(l.id, { label: e.target.value })} />
            )}
            {l.kind === "clients" && (
              <span className="fc-unit">
                <input className="fc-input fc-input--pct" type="number" min={0} step={1} value={l.count ?? 1} onChange={(e) => setLine(l.id, { count: Math.max(0, Number(e.target.value) || 0) })} />
                clients/mois à
              </span>
            )}
            <span className="fc-unit">
              <input className="fc-input fc-input--num" type="number" min={0} step={50} value={l.amount} onChange={(e) => setLine(l.id, { amount: Math.max(0, Number(e.target.value) || 0) })} />
              {l.kind === "salaire" ? "€ brut/mois" : oneOff ? "€" : "€/mois"}
            </span>
            {l.kind === "salaire" && (
              <span className="fc-unit">
                + <input className="fc-input fc-input--pct" type="number" min={0} max={100} step={1} value={l.charges ?? DEFAULT_CHARGES} onChange={(e) => setLine(l.id, { charges: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} />% charges
              </span>
            )}
            <span className="fc-unit">
              {oneOff ? "en" : "de"}
              <input className="fc-input" type="month" value={l.from} onChange={(e) => e.target.value && setLine(l.id, { from: e.target.value, to: l.to && l.to < e.target.value ? null : l.to })} />
            </span>
            {!oneOff && (
              <span className="fc-unit">
                à
                <input className="fc-input" type="month" value={l.to ?? ""} min={l.from} onChange={(e) => setLine(l.id, { to: e.target.value || null })} title="Vide : jusqu'au bout" />
              </span>
            )}
            <button type="button" className="fc-remove" onClick={() => removeLine(l.id)} aria-label="Retirer cette hypothèse" title="Retirer">
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* ─── Graphiques ──────────────────────────────────────────────────────────── */

function ForecastChart({ base, result }: { base: ForecastBase; result: ForecastResult }) {
  const c = useChartColors();
  const withCash = result.cash != null;
  const data = [
    ...base.actuals.map((a) => ({ label: `${monthLabel(a.month)} (réel)`, recettes: a.revenue, couts: a.costs, ligne: null as number | null })),
    ...result.months.map((m, i) => ({ label: monthLabel(m), recettes: result.revenueTotal[i], couts: result.costsTotal[i], ligne: withCash ? result.cash![i] : result.cumulative[i] })),
  ];
  const lineName = withCash ? "Trésorerie" : "Résultat cumulé";
  return (
    <ResponsiveContainer width="100%" height={320}>
      <ComposedChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 0 }} barGap={2} barCategoryGap="22%">
        <CartesianGrid {...gridProps(c)} />
        <XAxis dataKey="label" tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} interval="preserveStartEnd" />
        <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={compactEur} width={64} />
        <Tooltip cursor={{ fill: c.grid }} content={(p) => <Tip active={p.active} label={p.label as string} payload={p.payload as never} />} />
        <Legend {...legendProps(c)} />
        <ReferenceLine y={0} stroke={c.muted} />
        {base.actuals.length > 0 && <ReferenceLine x={monthLabel(result.months[0])} stroke={c.textMuted} strokeDasharray="3 3" label={{ value: "prévu →", position: "insideTopLeft", fill: c.textMuted, fontSize: 11 }} />}
        <Bar name="Recettes HT" dataKey="recettes" fill={c.revenue} radius={BAR_RADIUS} maxBarSize={24} />
        <Bar name="Coûts HT" dataKey="couts" fill={c.expense} radius={BAR_RADIUS} maxBarSize={24} />
        <Line name={lineName} type="monotone" dataKey="ligne" stroke={c.profit} strokeWidth={LINE_WIDTH} dot={lineDot(c, c.profit)} activeDot={lineActiveDot(c, c.profit)} connectNulls={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function CompareChart({ base, items }: { base: ForecastBase; items: ForecastScenario[] }) {
  const c = useChartColors();
  const cash = items.every((s) => s.openingCash != null);
  const results = items.map((s) => computeForecast(base, s));
  const longest = results.reduce((a, r) => (r.months.length > a.months.length ? r : a), results[0]);
  const data = longest.months.map((m, i) => ({
    label: monthLabel(m),
    ...Object.fromEntries(results.map((r, j) => [`s${j}`, i < r.months.length ? (cash ? r.cash![i] : r.cumulative[i]) : null])),
  }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid {...gridProps(c)} />
        <XAxis dataKey="label" tick={axisStyle(c)} axisLine={false} tickLine={false} dy={6} interval="preserveStartEnd" />
        <YAxis tick={axisStyle(c)} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={compactEur} width={64} />
        <Tooltip content={(p) => <Tip active={p.active} label={p.label as string} payload={p.payload as never} />} />
        <Legend {...legendProps(c)} />
        <ReferenceLine y={0} stroke={c.muted} />
        {items.map((s, j) => {
          const color = c.series[j % c.series.length];
          return <Line key={j} name={s.name || `Scénario ${j + 1}`} type="monotone" dataKey={`s${j}`} stroke={color} strokeWidth={LINE_WIDTH} dot={false} activeDot={lineActiveDot(c, color)} />;
        })}
      </LineChart>
    </ResponsiveContainer>
  );
}

/* ─── Tableau mois par mois ───────────────────────────────────────────────── */

function MonthTable({ base, result }: { base: ForecastBase; result: ForecastResult }) {
  const actualCells = (f?: (a: ForecastBase["actuals"][number]) => number) =>
    base.actuals.map((a) => (
      <td key={a.month} className="an-num fc-actual">
        {f ? eur0(f(a)) : ""}
      </td>
    ));
  const cells = (values: number[]) => values.map((v, i) => <td key={result.months[i]} className={`an-num${v < 0 ? " fc-neg" : ""}`}>{v === 0 ? "—" : eur0(v)}</td>);
  const section = (label: string) => (
    <tr className="an-split">
      <td colSpan={base.actuals.length + result.months.length + 2}>{label}</td>
    </tr>
  );
  return (
    <div className="an-scroll">
      <table className="an-table fc-month-table">
        <thead>
          <tr>
            <th><span className="an-th">€ HT</span></th>
            {base.actuals.map((a) => (
              <th key={a.month} className="an-num fc-actual"><span className="an-th">{monthLabel(a.month)}</span></th>
            ))}
            {result.months.map((m) => (
              <th key={m} className="an-num"><span className="an-th">{monthLabel(m)}</span></th>
            ))}
            <th className="an-num"><span className="an-th">Total</span></th>
          </tr>
        </thead>
        <tbody>
          {section("Recettes")}
          {result.revenue.map((r) => (
            <tr key={r.key}>
              <td title={r.hint}>{r.label}</td>
              {actualCells()}
              {cells(r.values)}
              <td className="an-num">{eur0(r.total)}</td>
            </tr>
          ))}
          <tr className="fc-subtotal">
            <td>Total recettes</td>
            {actualCells((a) => a.revenue)}
            {cells(result.revenueTotal)}
            <td className="an-num">{eur0(result.totals.revenue)}</td>
          </tr>
          {section("Coûts")}
          {result.costs.map((r) => (
            <tr key={r.key}>
              <td title={r.hint}>{r.label}</td>
              {actualCells()}
              {cells(r.values)}
              <td className="an-num">{eur0(r.total)}</td>
            </tr>
          ))}
          <tr className="fc-subtotal">
            <td>Total coûts</td>
            {actualCells((a) => a.costs)}
            {cells(result.costsTotal)}
            <td className="an-num">{eur0(result.totals.costs)}</td>
          </tr>
          {section("Résultat")}
          <tr className="fc-subtotal">
            <td>Résultat du mois</td>
            {actualCells((a) => a.revenue - a.costs)}
            {cells(result.result)}
            <td className="an-num">{eur0(result.totals.result)}</td>
          </tr>
          <tr>
            <td>Résultat cumulé</td>
            {actualCells()}
            {cells(result.cumulative)}
            <td />
          </tr>
          {result.cash && (
            <tr className="fc-subtotal">
              <td>Trésorerie fin de mois</td>
              {actualCells()}
              {cells(result.cash)}
              <td />
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
