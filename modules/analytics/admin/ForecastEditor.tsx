"use client";

import { useMemo, useState } from "react";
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
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  axisStyle,
  BAR_RADIUS,
  compactEur,
  gridProps,
  legendProps,
  LINE_WIDTH,
  lineActiveDot,
  Tip,
  useChartColors,
} from "@/modules/analytics/admin/charts";
import {
  Card,
  clientHref,
  eur0,
  Fold,
  Kpi,
} from "@/modules/analytics/admin/ui";
import {
  cascadeSteps,
  computeForecast,
  DEFAULT_CHARGES,
  describeLine,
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
 * L'éditeur du prévisionnel (refait le 16/12/2026 : « le récit » + « le simulateur »).
 *
 * À gauche, un panneau toujours visible : les réglages du scénario et ses hypothèses, chacune avec un interrupteur pour
 * voir ce qu'elle change. À droite, la réponse d'abord — une phrase et trois chiffres —, la trésorerie (avec, en
 * pointillé, le scénario tel qu'enregistré), d'où vient le résultat, les recettes et coûts mois par mois, les essais,
 * les dépenses de départ ; le tableau détaillé est replié. Tout se recalcule dans le navigateur à chaque modification ;
 * « Enregistrer » écrit le scénario dans `forecasts`.
 */

type Saved = { scenario: ForecastScenario; savedJson: string | null };

const API = "/payload-api/forecasts";
const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `l${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
const toJson = (s: ForecastScenario) => JSON.stringify({ ...s, id: undefined });
const numOrNull = (v: string): number | null =>
  v.trim() === "" ? null : Number(v.replace(",", "."));
const pctClamp = (v: string) => Math.min(100, Math.max(0, Number(v) || 0));
const kindOf = (k: LineKind) => LINE_KINDS.find((x) => x.value === k)!;
const isOneOff = (k: LineKind) =>
  k === "cout-ponctuel" || k === "recette-ponctuelle";

export function ForecastEditor({
  base,
  initial,
}: {
  base: ForecastBase;
  initial: ForecastScenario[];
}) {
  const [items, setItems] = useState<Saved[]>(() =>
    initial.length
      ? initial.map((s) => ({ scenario: s, savedJson: toJson(s) }))
      : [{ scenario: emptyScenario(), savedJson: null }],
  );
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    tone: "ok" | "bad";
    text: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [openLine, setOpenLine] = useState<string | null>(null);

  const current = items[Math.min(active, items.length - 1)];
  const s = current.scenario;
  const dirty = current.savedJson !== toJson(s);
  const result = useMemo(() => computeForecast(base, s), [base, s]);
  // Le scénario tel qu'enregistré, pour la courbe en pointillé : seulement s'il diffère de l'écran.
  const savedResult = useMemo(
    () =>
      dirty && current.savedJson
        ? computeForecast(
            base,
            JSON.parse(current.savedJson) as ForecastScenario,
          )
        : null,
    [base, dirty, current.savedJson],
  );

  const update = (patch: Partial<ForecastScenario>) => {
    setMessage(null);
    setItems((prev) =>
      prev.map((it, i) =>
        i === active ? { ...it, scenario: { ...it.scenario, ...patch } } : it,
      ),
    );
  };
  const setLine = (id: string, patch: Partial<ForecastLine>) =>
    update({
      lines: s.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  const addLine = (kind: LineKind, extra: Partial<ForecastLine> = {}) => {
    const id = newId();
    update({
      lines: [
        ...s.lines,
        {
          id,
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
    setOpenLine(id);
  };
  const removeLine = (id: string) =>
    update({ lines: s.lines.filter((l) => l.id !== id) });

  const setProspect = (
    client: string,
    patch: { probability?: number; month?: string },
  ) => {
    const p = result.prospects.find((x) => x.id === client)!;
    const rest = s.prospects.filter((x) => x.client !== client);
    update({
      prospects: [
        ...rest,
        {
          client,
          probability: patch.probability ?? p.probability,
          month: patch.month ?? p.signMonth,
        },
      ],
    });
  };
  const resetProspect = (client: string) =>
    update({ prospects: s.prospects.filter((x) => x.client !== client) });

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
      const saved: ForecastScenario = {
        ...s,
        name: body.name,
        id: json.doc?.id ?? s.id,
      };
      setItems((prev) =>
        prev.map((it, i) => {
          if (i === active)
            return { scenario: saved, savedJson: toJson(saved) };
          // Une seule référence : le serveur retire la marque des autres, l'écran aussi.
          if (saved.reference && it.scenario.reference) {
            const other = { ...it.scenario, reference: false };
            return {
              scenario: other,
              savedJson: it.savedJson == null ? null : toJson(other),
            };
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
      ? {
          ...s,
          id: undefined,
          name: `${s.name} (copie)`,
          reference: false,
          lines: s.lines.map((l) => ({ ...l, id: newId() })),
        }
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
        const res = await fetch(`${API}/${s.id}`, {
          method: "DELETE",
          credentials: "include",
        });
        if (!res.ok) throw new Error(`Suppression refusée (${res.status}).`);
      }
      setItems((prev) => {
        const left = prev.filter((_, i) => i !== active);
        return left.length
          ? left
          : [{ scenario: emptyScenario(), savedJson: null }];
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

  const choose = (i: number) => {
    setActive(i);
    setConfirmDelete(false);
    setMessage(null);
    setOpenLine(null);
  };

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
              onClick={() => choose(i)}
            >
              {it.scenario.name || "Sans nom"}
              {it.scenario.reference && (
                <span className="fc-tab__ref" title="Lu par les agents">
                  référence
                </span>
              )}
              {it.savedJson !== toJson(it.scenario) && (
                <span
                  className="fc-tab__dot"
                  title="Modifications non enregistrées"
                />
              )}
            </button>
          ))}
          <button
            type="button"
            className="fc-tab fc-tab--add"
            onClick={() => addScenario(false)}
          >
            + Nouveau
          </button>
        </div>
        <div className="fc-actions">
          <button
            type="button"
            className="an-btn"
            onClick={() => addScenario(true)}
            disabled={busy}
          >
            Dupliquer
          </button>
          <button
            type="button"
            className={`an-btn${confirmDelete ? " fc-btn--danger" : ""}`}
            onClick={remove}
            disabled={busy}
          >
            {confirmDelete ? "Confirmer la suppression" : "Supprimer"}
          </button>
          <button
            type="button"
            className="an-btn fc-btn--primary"
            onClick={save}
            disabled={busy || (!dirty && s.id != null)}
          >
            {busy
              ? "…"
              : s.id == null
                ? "Enregistrer"
                : dirty
                  ? "Enregistrer les modifications"
                  : "Enregistré"}
          </button>
        </div>
      </div>
      {message && (
        <p className={`fc-msg fc-msg--${message.tone}`}>{message.text}</p>
      )}

      <div className="fc-layout">
        <Panel
          s={s}
          base={base}
          update={update}
          setLine={setLine}
          removeLine={removeLine}
          addLine={addLine}
          openLine={openLine}
          setOpenLine={setOpenLine}
        />

        <div className="fc-main">
          <Verdict s={s} result={result} />

          <Card
            title={
              result.cash
                ? "Trésorerie, mois par mois"
                : "Résultat cumulé, mois par mois"
            }
            sub={
              result.cash
                ? "Fin de mois, après recettes et coûts"
                : "Saisissez la trésorerie de départ (à gauche) pour suivre le solde du compte"
            }
            wide
          >
            <CashChart s={s} result={result} saved={savedResult} />
          </Card>

          <div className="fc-duo">
            <Card
              title="Recettes et coûts par mois"
              sub={`Les 3 derniers mois réels (${base.costWindow}), puis le prévu — HT`}
            >
              <FlowChart base={base} result={result} />
            </Card>
            <Card
              title="D'où vient le résultat"
              sub={`Sur les ${s.horizon} mois du scénario, HT`}
            >
              <CascadeChart result={result} />
            </Card>
          </div>

          {items.length > 1 && (
            <Card
              title="Les scénarios côte à côte"
              sub={
                items.every((it) => it.scenario.openingCash != null)
                  ? "Trésorerie de fin de mois, même échelle pour tous"
                  : "Résultat cumulé, même échelle pour tous (la trésorerie s'affiche quand chaque scénario a la sienne)"
              }
              wide
            >
              <Compare
                base={base}
                items={items.map((it) => it.scenario)}
                active={active}
                onPick={choose}
              />
            </Card>
          )}

          <div className="fc-duo">
            <Card
              title="Essais et signatures en cours"
              sub="Glissez pour régler la chance qu'ils signent"
            >
              <Prospects
                base={base}
                result={result}
                setProspect={setProspect}
                resetProspect={resetProspect}
              />
            </Card>
            <Card
              title="Dépenses de départ"
              sub={`Moyenne par mois, ${base.costWindow} (HT, hors impôts et dépenses ponctuelles)`}
            >
              <Costs base={base} s={s} addLine={addLine} />
            </Card>
          </div>

          <Fold
            title="Mois par mois"
            sub="Le détail ligne par ligne, HT, hors impôts et TVA"
          >
            <MonthTable base={base} result={result} />
          </Fold>

          <label className="fc-notes">
            <span className="fc-field__label">Notes sur ce scénario</span>
            <textarea
              className="fc-input"
              rows={3}
              value={s.notes ?? ""}
              onChange={(e) => update({ notes: e.target.value })}
              placeholder="Ce que ce scénario suppose, ce qu'il faut surveiller…"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

/* ─── Le panneau : réglages et hypothèses ─────────────────────────────────── */

function Panel({
  s,
  base,
  update,
  setLine,
  removeLine,
  addLine,
  openLine,
  setOpenLine,
}: {
  s: ForecastScenario;
  base: ForecastBase;
  update: (p: Partial<ForecastScenario>) => void;
  setLine: (id: string, p: Partial<ForecastLine>) => void;
  removeLine: (id: string) => void;
  addLine: (k: LineKind, extra?: Partial<ForecastLine>) => void;
  openLine: string | null;
  setOpenLine: (id: string | null) => void;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <aside className="fc-panel" aria-label="Réglages du scénario">
      <div className="fc-panel__group">
        <span className="fc-panel__title">Réglages</span>
        <label className="fc-ctl">
          <span className="fc-ctl__top">Nom</span>
          <input
            className="fc-input"
            value={s.name}
            onChange={(e) => update({ name: e.target.value })}
          />
        </label>
        <div className="fc-ctl">
          <span className="fc-ctl__top">Horizon</span>
          <div className="fc-seg" role="group" aria-label="Horizon">
            {HORIZONS.map((h) => (
              <button
                key={h}
                type="button"
                className={`fc-seg__btn${s.horizon === h ? " is-on" : ""}`}
                aria-pressed={s.horizon === h}
                onClick={() => update({ horizon: h })}
              >
                {h} mois
              </button>
            ))}
          </div>
        </div>
        <label className="fc-ctl">
          <span className="fc-ctl__top">
            Chance qu&apos;un essai signe{" "}
            <output>{s.trialProbability} %</output>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={s.trialProbability}
            onChange={(e) =>
              update({ trialProbability: pctClamp(e.target.value) })
            }
          />
          <span className="fc-ctl__hint">
            Signature en cours : {SIGNATURE_PROBABILITY} %
          </span>
        </label>
        <label className="fc-ctl">
          <span className="fc-ctl__top">Trésorerie de départ</span>
          <span className="fc-unit">
            <input
              className="fc-input fc-input--num"
              type="number"
              step={500}
              value={s.openingCash ?? ""}
              placeholder="à saisir"
              onChange={(e) =>
                update({ openingCash: numOrNull(e.target.value) })
              }
            />
            €
          </span>
          <span className="fc-ctl__hint">
            Sur le compte au 1er {monthLabel(base.from)}
          </span>
        </label>
        <label className="fc-ctl">
          <span className="fc-ctl__top">Alerte sous</span>
          <span className="fc-unit">
            <input
              className="fc-input fc-input--num"
              type="number"
              step={500}
              value={s.cashAlert ?? ""}
              placeholder="aucune"
              onChange={(e) => update({ cashAlert: numOrNull(e.target.value) })}
            />
            €
          </span>
        </label>
        <label className="fc-check">
          <input
            type="checkbox"
            checked={!!s.reference}
            onChange={(e) => update({ reference: e.target.checked })}
          />
          Prévisionnel de référence{" "}
          <span className="fc-field__hint">(lu par les agents)</span>
        </label>
      </div>

      <div className="fc-panel__group">
        <span className="fc-panel__title">Hypothèses</span>
        {s.lines.length === 0 && (
          <p className="fc-empty">
            Aucune : le scénario suit le point de départ.
          </p>
        )}
        <div className="fc-hyps">
          {s.lines.map((l) => (
            <Hypothesis
              key={l.id}
              l={l}
              base={base}
              open={openLine === l.id}
              onOpen={() => setOpenLine(openLine === l.id ? null : l.id)}
              setLine={setLine}
              removeLine={removeLine}
            />
          ))}
        </div>
        {adding ? (
          <div className="fc-addmenu">
            {LINE_KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                className={`fc-addmenu__item fc-addmenu__item--${k.side}`}
                title={k.hint}
                onClick={() => {
                  addLine(
                    k.value,
                    k.value === "poste"
                      ? { poste: base.costs[0]?.poste ?? "" }
                      : {},
                  );
                  setAdding(false);
                }}
              >
                {k.side === "recette" ? "↗" : "↘"} {k.label}
              </button>
            ))}
            <button
              type="button"
              className="fc-link"
              onClick={() => setAdding(false)}
            >
              annuler
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="fc-addbtn"
            onClick={() => setAdding(true)}
          >
            + Ajouter une hypothèse
          </button>
        )}
      </div>
    </aside>
  );
}

/** Une hypothèse : interrupteur, résumé, et ses champs quand on l'ouvre. */
function Hypothesis({
  l,
  base,
  open,
  onOpen,
  setLine,
  removeLine,
}: {
  l: ForecastLine;
  base: ForecastBase;
  open: boolean;
  onOpen: () => void;
  setLine: (id: string, p: Partial<ForecastLine>) => void;
  removeLine: (id: string) => void;
}) {
  const kind = kindOf(l.kind);
  const oneOff = isOneOff(l.kind);
  const postes = [
    ...new Set([
      ...base.costs.map((c) => c.poste),
      ...(l.poste ? [l.poste] : []),
    ]),
  ];
  const on = !l.off;
  return (
    <div
      className={`fc-hyp fc-hyp--${kind.side}${on ? "" : " is-off"}${open ? " is-open" : ""}`}
    >
      <div className="fc-hyp__head">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={
            on ? "Éteindre cette hypothèse" : "Allumer cette hypothèse"
          }
          title={
            on
              ? "Éteindre : le calcul l'ignore, elle reste dans le scénario"
              : "Allumer"
          }
          className="fc-switch"
          onClick={() => setLine(l.id, { off: on ? true : undefined })}
        />
        <button
          type="button"
          className="fc-hyp__sum"
          onClick={onOpen}
          aria-expanded={open}
        >
          <span className="fc-hyp__name">
            {l.kind === "poste" ? l.poste || "Poste" : l.label || kind.label}
          </span>
          <span className="fc-hyp__desc">{describeLine(l)}</span>
        </button>
      </div>
      {open && (
        <div className="fc-hyp__body">
          <span className="fc-hyp__kind">{kind.label}</span>
          {l.kind === "poste" ? (
            <select
              className="fc-input"
              value={l.poste ?? ""}
              onChange={(e) => setLine(l.id, { poste: e.target.value })}
            >
              {postes.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          ) : (
            <input
              className="fc-input"
              value={l.label}
              placeholder={
                l.kind === "salaire"
                  ? "Poste (ex. commercial)"
                  : l.kind === "clients"
                    ? "Ex. leads Google Ads"
                    : "Libellé"
              }
              onChange={(e) => setLine(l.id, { label: e.target.value })}
            />
          )}
          {l.kind === "clients" && (
            <span className="fc-unit">
              <input
                className="fc-input fc-input--pct"
                type="number"
                min={0}
                step={1}
                value={l.count ?? 1}
                onChange={(e) =>
                  setLine(l.id, {
                    count: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
              clients/mois à
            </span>
          )}
          <span className="fc-unit">
            <input
              className="fc-input fc-input--num"
              type="number"
              min={0}
              step={50}
              value={l.amount}
              onChange={(e) =>
                setLine(l.id, {
                  amount: Math.max(0, Number(e.target.value) || 0),
                })
              }
            />
            {l.kind === "salaire" ? "€ brut/mois" : oneOff ? "€" : "€/mois"}
          </span>
          {l.kind === "salaire" && (
            <span className="fc-unit">
              +{" "}
              <input
                className="fc-input fc-input--pct"
                type="number"
                min={0}
                max={100}
                step={1}
                value={l.charges ?? DEFAULT_CHARGES}
                onChange={(e) =>
                  setLine(l.id, { charges: pctClamp(e.target.value) })
                }
              />
              % charges
            </span>
          )}
          <span className="fc-unit">
            {oneOff ? "en" : "de"}
            <input
              className="fc-input"
              type="month"
              value={l.from}
              onChange={(e) =>
                e.target.value &&
                setLine(l.id, {
                  from: e.target.value,
                  to: l.to && l.to < e.target.value ? null : l.to,
                })
              }
            />
          </span>
          {!oneOff && (
            <span className="fc-unit">
              à
              <input
                className="fc-input"
                type="month"
                value={l.to ?? ""}
                min={l.from}
                onChange={(e) => setLine(l.id, { to: e.target.value || null })}
                title="Vide : jusqu'au bout"
              />
            </span>
          )}
          <button
            type="button"
            className="fc-link fc-link--danger"
            onClick={() => removeLine(l.id)}
          >
            Retirer l&apos;hypothèse
          </button>
        </div>
      )}
    </div>
  );
}

/* ─── La réponse : une phrase, trois chiffres ─────────────────────────────── */

function Verdict({
  s,
  result,
}: {
  s: ForecastScenario;
  result: ForecastResult;
}) {
  const lastMonth = result.months.at(-1)!;
  const end = result.cash ? result.cash.at(-1)! : result.cumulative.at(-1)!;
  const gain = result.totals.result;
  const alert = result.alertMonth;
  return (
    <div className="an-hero">
      <p className="an-story">
        {result.cash ? (
          <>
            Avec ce scénario, Tim finit {monthLabel(lastMonth)} avec{" "}
            <b>{eur0(end)}</b> sur le compte, soit{" "}
            <b className={gain >= 0 ? "an-story__up" : "an-story__down"}>
              {gain >= 0 ? "+" : "−"}
              {eur0(Math.abs(gain))}
            </b>{" "}
            en {s.horizon} mois.{" "}
          </>
        ) : (
          <>
            Avec ce scénario, Tim gagne{" "}
            <b className={gain >= 0 ? "an-story__up" : "an-story__down"}>
              {gain >= 0 ? "" : "−"}
              {eur0(Math.abs(gain))}
            </b>{" "}
            sur {s.horizon} mois.{" "}
          </>
        )}
        {result.breakEven ? (
          <>
            Le résultat du mois est positif dès{" "}
            <b>{monthLabel(result.breakEven)}</b>
            {alert ? ", " : "."}
          </>
        ) : (
          <>Pas d&apos;équilibre sur l&apos;horizon{alert ? ", " : "."}</>
        )}
        {alert && (
          <>
            et la trésorerie passe{" "}
            <b className="an-story__down">
              sous l&apos;alerte en {monthLabel(alert)}
            </b>
            .
          </>
        )}
      </p>
      <div className="an-kpis">
        <Kpi
          tone="green"
          label={
            result.cash
              ? `Trésorerie fin ${monthLabel(lastMonth)}`
              : `Résultat sur ${s.horizon} mois`
          }
          value={eur0(end)}
          alert={end < 0}
          sub={
            result.cash
              ? `${gain >= 0 ? "+" : "−"}${eur0(Math.abs(gain))} depuis le départ`
              : "recettes − coûts, HT"
          }
          spark={result.cash ?? result.cumulative}
        />
        <Kpi
          tone={alert ? "red" : "slate"}
          label="Point bas"
          value={result.minCash ? eur0(result.minCash.value) : "—"}
          alert={!!alert}
          sub={
            result.minCash
              ? alert
                ? `sous l'alerte dès ${monthLabel(alert)}`
                : `en ${monthLabel(result.minCash.month)}${s.cashAlert != null ? ` · alerte à ${eur0(s.cashAlert)}` : ""}`
              : "saisissez la trésorerie de départ"
          }
        />
        <Kpi
          tone="amber"
          label="Équilibre"
          value={
            result.breakEven
              ? monthLabel(result.breakEven)
              : "Pas sur l'horizon"
          }
          sub="résultat du mois positif, durablement"
        />
      </div>
    </div>
  );
}

/* ─── Graphiques ──────────────────────────────────────────────────────────── */

function CashChart({
  s,
  result,
  saved,
}: {
  s: ForecastScenario;
  result: ForecastResult;
  saved: ForecastResult | null;
}) {
  const c = useChartColors();
  const values = result.cash ?? result.cumulative;
  const savedValues = saved
    ? result.cash
      ? saved.cash
      : saved.cumulative
    : null;
  const data = result.months.map((m, i) => ({
    label: monthLabel(m),
    solde: values[i],
    enregistre: savedValues?.[i] ?? null,
  }));
  const name = result.cash ? "Trésorerie" : "Résultat cumulé";
  const low = values.reduce((a, v, i) => (v < values[a] ? i : a), 0);
  const alertBreached = result.alertMonth != null;
  // Sans trésorerie, un cumul qui ne fait que monter n'a pas de « point bas » utile.
  const showLow = result.cash != null || values[low] < 0;
  return (
    <ResponsiveContainer width="100%" height={290}>
      <ComposedChart
        data={data}
        margin={{ top: 18, right: 18, left: 0, bottom: 0 }}
      >
        <defs>
          <linearGradient id="fc-cash-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={c.profit} stopOpacity={0.24} />
            <stop offset="100%" stopColor={c.profit} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid {...gridProps(c)} />
        <XAxis
          dataKey="label"
          tick={axisStyle(c)}
          axisLine={false}
          tickLine={false}
          dy={6}
          interval="preserveStartEnd"
        />
        <YAxis
          tick={axisStyle(c)}
          axisLine={false}
          tickLine={false}
          allowDecimals={false}
          tickFormatter={compactEur}
          width={64}
        />
        <Tooltip
          content={(p) => (
            <Tip
              active={p.active}
              label={p.label as string}
              payload={p.payload as never}
            />
          )}
        />
        <Legend {...legendProps(c)} />
        <ReferenceLine y={0} stroke={c.muted} />
        {result.cash && s.cashAlert != null && (
          <ReferenceLine
            y={s.cashAlert}
            stroke={c.expense}
            strokeDasharray="5 4"
            strokeWidth={1.5}
            label={{
              value: `alerte ${compactEur(s.cashAlert)}`,
              position: "insideBottomRight",
              fill: c.expense,
              fontSize: 11,
              fontWeight: 600,
            }}
          />
        )}
        <Area
          name={name}
          type="monotone"
          dataKey="solde"
          stroke={c.profit}
          strokeWidth={LINE_WIDTH + 0.5}
          fill="url(#fc-cash-fill)"
          dot={false}
          activeDot={lineActiveDot(c, c.profit)}
          isAnimationActive={false}
        />
        {savedValues && (
          <Line
            name="Tel qu'enregistré"
            type="monotone"
            dataKey="enregistre"
            stroke={c.other}
            strokeWidth={2}
            strokeDasharray="4 4"
            dot={false}
            activeDot={false}
            isAnimationActive={false}
          />
        )}
        {showLow && (
          <ReferenceDot
            x={data[low].label}
            y={values[low]}
            r={5}
            fill={c.surface}
            stroke={alertBreached ? c.expense : c.profit}
            strokeWidth={2.5}
            label={{
              value: `point bas ${compactEur(Math.round(values[low]))}`,
              position: low === 0 ? "top" : low > data.length - 3 ? "left" : "bottom",
              fill: c.text,
              fontSize: 11,
              fontWeight: 600,
            }}
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Recettes et coûts côte à côte : la même échelle, en euros par mois (le cumul a son propre graphique). */
function FlowChart({
  base,
  result,
}: {
  base: ForecastBase;
  result: ForecastResult;
}) {
  const c = useChartColors();
  const data = [
    ...base.actuals.map((a) => ({
      label: monthLabel(a.month),
      recettes: a.revenue,
      couts: a.costs,
      real: true,
    })),
    ...result.months.map((m, i) => ({
      label: monthLabel(m),
      recettes: result.revenueTotal[i] as number | null,
      couts: result.costsTotal[i] as number | null,
      real: false,
    })),
  ];
  const unknown = base.actuals
    .filter((a) => a.revenue == null || a.costs == null)
    .map((a) => monthLabel(a.month));
  const firstPlanned = result.months[0] ? monthLabel(result.months[0]) : null;
  return (
    <>
      <ResponsiveContainer width="100%" height={250}>
        <BarChart
          data={data}
          margin={{ top: 12, right: 8, left: 0, bottom: 0 }}
          barGap={2}
          barCategoryGap="16%"
        >
          <CartesianGrid {...gridProps(c)} />
          <XAxis
            dataKey="label"
            tick={axisStyle(c)}
            axisLine={false}
            tickLine={false}
            dy={6}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={axisStyle(c)}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            tickFormatter={compactEur}
            width={60}
          />
          <Tooltip
            cursor={{ fill: c.grid }}
            content={(p) => (
              <Tip
                active={p.active}
                label={`${p.label as string}${(p.payload?.[0]?.payload as { real?: boolean } | undefined)?.real ? " (réel)" : ""}`}
                payload={p.payload as never}
              />
            )}
          />
          <Legend {...legendProps(c)} />
          {base.actuals.length > 0 && firstPlanned && (
            <ReferenceLine
              x={firstPlanned}
              stroke={c.textMuted}
              strokeDasharray="3 3"
              label={{
                value: "prévu →",
                position: "insideTopLeft",
                fill: c.textMuted,
                fontSize: 11,
              }}
            />
          )}
          <Bar
            name="Recettes HT"
            dataKey="recettes"
            fill={c.revenue}
            radius={BAR_RADIUS}
            maxBarSize={22}
          >
            {data.map((d) => (
              <Cell key={d.label} fillOpacity={d.real ? 0.45 : 1} />
            ))}
          </Bar>
          <Bar
            name="Coûts HT"
            dataKey="couts"
            fill={c.expense}
            radius={BAR_RADIUS}
            maxBarSize={22}
          >
            {data.map((d) => (
              <Cell key={d.label} fillOpacity={d.real ? 0.45 : 1} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="fc-chart-note">
        Les mois réels sont en couleurs pâles.
        {unknown.length > 0 &&
          ` Inconnu pour ${unknown.join(", ")} : Pennylane n'a pas répondu (ce n'est pas 0 €).`}
      </p>
    </>
  );
}

/** La cascade : chaque apport ou dépense de l'horizon, posé sur le précédent, jusqu'au résultat. */
function CascadeChart({ result }: { result: ForecastResult }) {
  const c = useChartColors();
  const steps = cascadeSteps(result);
  // Chaque marche part du total des précédentes.
  const starts = steps.map((_, i) =>
    steps.slice(0, i).reduce((a, x) => a + x.value, 0),
  );
  const run = steps.reduce((a, x) => a + x.value, 0);
  const data = [
    ...steps.map((st, i) => ({
      label: st.label,
      value: st.value,
      base: Math.min(starts[i], starts[i] + st.value),
      size: Math.abs(st.value),
      color: st.value >= 0 ? c.revenue : c.expense,
    })),
    {
      label: "Résultat",
      value: run,
      base: Math.min(0, run),
      size: Math.abs(run),
      color: run >= 0 ? c.profit : c.expense,
    },
  ];
  return (
    <ResponsiveContainer width="100%" height={276}>
      <BarChart
        data={data}
        margin={{ top: 22, right: 8, left: 0, bottom: 0 }}
        barCategoryGap="22%"
      >
        <CartesianGrid {...gridProps(c)} />
        <XAxis
          dataKey="label"
          tick={{ ...axisStyle(c), fontSize: 10.5 }}
          axisLine={false}
          tickLine={false}
          interval={0}
          dy={6}
        />
        <YAxis
          tick={axisStyle(c)}
          axisLine={false}
          tickLine={false}
          allowDecimals={false}
          tickFormatter={compactEur}
          width={60}
        />
        <Tooltip
          cursor={{ fill: c.grid }}
          content={(p) => {
            const d = p.payload?.[0]?.payload as
              (typeof data)[number] | undefined;
            return d ? (
              <Tip
                active={p.active}
                label={d.label}
                payload={[{ name: d.label, value: d.value, color: d.color }]}
              />
            ) : null;
          }}
        />
        <ReferenceLine y={0} stroke={c.muted} />
        <Bar
          dataKey="base"
          stackId="w"
          fill="transparent"
          isAnimationActive={false}
        />
        <Bar
          dataKey="size"
          stackId="w"
          radius={[4, 4, 4, 4]}
          isAnimationActive={false}
        >
          {data.map((d) => (
            <Cell key={d.label} fill={d.color} />
          ))}
          <LabelList
            dataKey="value"
            position="top"
            formatter={(v) =>
              typeof v === "number"
                ? `${v > 0 ? "+" : ""}${compactEur(Math.round(v))}`
                : ""
            }
            style={{ fill: c.text, fontSize: 11, fontWeight: 600 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Les scénarios en petits graphiques, à la même échelle ; un clic ouvre le scénario. */
function Compare({
  base,
  items,
  active,
  onPick,
}: {
  base: ForecastBase;
  items: ForecastScenario[];
  active: number;
  onPick: (i: number) => void;
}) {
  const c = useChartColors();
  const cash = items.every((s) => s.openingCash != null);
  const results = items.map((s) => computeForecast(base, s));
  const series = results.map((r) => (cash ? r.cash! : r.cumulative));
  const all = series.flat();
  const domain: [number, number] = [Math.min(0, ...all), Math.max(0, ...all)];
  return (
    <div className="fc-mult">
      {items.map((s, i) => {
        const values = series[i];
        const r = results[i];
        return (
          <button
            key={String(s.id ?? `new-${i}`)}
            type="button"
            className={`fc-mini${i === active ? " is-on" : ""}`}
            onClick={() => onPick(i)}
          >
            <span className="fc-mini__head">
              <span>{s.name || `Scénario ${i + 1}`}</span>
              <b>{compactEur(Math.round(values.at(-1) ?? 0))}</b>
            </span>
            <ResponsiveContainer width="100%" height={64}>
              <LineChart
                data={values.map((v, j) => ({ j, v }))}
                margin={{ top: 4, right: 2, left: 2, bottom: 4 }}
              >
                <YAxis hide domain={domain} />
                {cash && s.cashAlert != null && (
                  <ReferenceLine
                    y={s.cashAlert}
                    stroke={c.expense}
                    strokeDasharray="3 3"
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="v"
                  stroke={c.profit}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
            <span className="fc-mini__foot">
              {r.alertMonth
                ? `⚠ sous l'alerte en ${monthLabel(r.alertMonth)}`
                : r.breakEven
                  ? `équilibre ${monthLabel(r.breakEven)}`
                  : "pas d'équilibre"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ─── Essais et dépenses de départ ────────────────────────────────────────── */

function Prospects({
  base,
  result,
  setProspect,
  resetProspect,
}: {
  base: ForecastBase;
  result: ForecastResult;
  setProspect: (
    id: string,
    p: { probability?: number; month?: string },
  ) => void;
  resetProspect: (id: string) => void;
}) {
  if (result.prospects.length === 0)
    return <p className="an-empty">Aucun essai ni signature en cours.</p>;
  const counted = result.prospects.reduce(
    (a, p) => a + (p.mrr * p.probability) / 100,
    0,
  );
  return (
    <div className="fc-pros">
      {result.prospects.map((p) => (
        <div key={p.id} className="fc-pro">
          <div className="fc-pro__who">
            <a href={clientHref(p.id)}>{p.name}</a>
            <span className="fc-sub">
              {eur0(p.mrr)}/mois ·{" "}
              {p.status === "en-signature"
                ? "en signature"
                : p.trialEnd
                  ? `essai jusqu'au ${new Date(p.trialEnd).toLocaleDateString("fr-FR")}`
                  : "en essai"}
            </span>
          </div>
          <label className="fc-pro__prob">
            <input
              type="range"
              min={0}
              max={100}
              step={10}
              value={p.probability}
              aria-label={`Chance que ${p.name} signe`}
              onChange={(e) =>
                setProspect(p.id, { probability: pctClamp(e.target.value) })
              }
            />
            <output>{p.probability} %</output>
          </label>
          <span className="fc-pro__when">
            dès{" "}
            <input
              className="fc-input"
              type="month"
              value={p.signMonth}
              min={base.from}
              onChange={(e) =>
                e.target.value && setProspect(p.id, { month: e.target.value })
              }
              aria-label={`Facturé dès, ${p.name}`}
            />
            {p.overridden && (
              <button
                type="button"
                className="fc-link"
                onClick={() => resetProspect(p.id)}
                title="Revenir au calcul par défaut"
              >
                réinitialiser
              </button>
            )}
          </span>
          <b className="fc-pro__count">{eur0((p.mrr * p.probability) / 100)}</b>
        </div>
      ))}
      <div className="fc-sum">
        <span>Compté chaque mois, une fois signés</span>
        <b>{eur0(counted)}</b>
      </div>
    </div>
  );
}

function Costs({
  base,
  s,
  addLine,
}: {
  base: ForecastBase;
  s: ForecastScenario;
  addLine: (k: LineKind, extra?: Partial<ForecastLine>) => void;
}) {
  if (base.costs.length === 0)
    return (
      <p className="an-empty">
        Aucune dépense lue : ajoutez-les en hypothèses.
      </p>
    );
  const max = Math.max(...base.costs.map((c) => c.monthly));
  return (
    <div className="fc-costs">
      {base.costs.map((c) => {
        const changed = s.lines.some(
          (l) => l.kind === "poste" && l.poste === c.poste && !l.off,
        );
        return (
          <div key={c.poste} className="fc-cost">
            <span className="fc-cost__name">
              {c.poste}
              {changed && (
                <span className="fc-sub">modifié dans les hypothèses</span>
              )}
            </span>
            <span className="fc-cost__track">
              <span style={{ width: `${(c.monthly / max) * 100}%` }} />
            </span>
            <span className="fc-cost__value">{eur0(c.monthly)}</span>
            <span className="fc-cost__actions">
              <button
                type="button"
                className="fc-link"
                onClick={() =>
                  addLine("poste", {
                    poste: c.poste,
                    amount: c.monthly,
                    label: "",
                  })
                }
              >
                modifier
              </button>
              <button
                type="button"
                className="fc-link"
                onClick={() =>
                  addLine("poste", { poste: c.poste, amount: 0, label: "" })
                }
              >
                supprimer
              </button>
            </span>
          </div>
        );
      })}
      <div className="fc-sum">
        <span>Total par mois</span>
        <b>{eur0(base.costs.reduce((a, c) => a + c.monthly, 0))}</b>
      </div>
    </div>
  );
}

/* ─── Tableau mois par mois ───────────────────────────────────────────────── */

function MonthTable({
  base,
  result,
}: {
  base: ForecastBase;
  result: ForecastResult;
}) {
  const actualCells = (
    f?: (a: ForecastBase["actuals"][number]) => number | null,
  ) =>
    base.actuals.map((a) => {
      const v = f ? f(a) : undefined;
      return (
        <td key={a.month} className="an-num fc-actual">
          {v === undefined ? "" : v === null ? "inconnu" : eur0(v)}
        </td>
      );
    });
  const cells = (values: number[]) =>
    values.map((v, i) => (
      <td key={result.months[i]} className={`an-num${v < 0 ? " fc-neg" : ""}`}>
        {v === 0 ? "—" : eur0(v)}
      </td>
    ));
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
            <th>
              <span className="an-th">€ HT</span>
            </th>
            {base.actuals.map((a) => (
              <th key={a.month} className="an-num fc-actual">
                <span className="an-th">{monthLabel(a.month)}</span>
              </th>
            ))}
            {result.months.map((m) => (
              <th key={m} className="an-num">
                <span className="an-th">{monthLabel(m)}</span>
              </th>
            ))}
            <th className="an-num">
              <span className="an-th">Total</span>
            </th>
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
            {actualCells((a) =>
              a.revenue == null || a.costs == null ? null : a.revenue - a.costs,
            )}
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
