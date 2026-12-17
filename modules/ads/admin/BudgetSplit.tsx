"use client";

import { useFormFields } from "@payloadcms/ui";

/**
 * Onglet Agent (17/12/2026) : le budget quotidien en une jauge — ce que l'agent a décidé de donner à l'IA et à Meta,
 * le plancher Meta et la part IA maximale. Remplace les cases grisées de la répartition : la décision se lit, elle ne
 * se saisit pas (elle est écrite par l'agent seul).
 */

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : v == null || v === "" ? null : Number(v) || 0);
const eur = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €`);

export function BudgetSplit() {
  const f = useFormFields(([fields]) => ({
    total: n(fields["agentBudget.totalDailyEur"]?.value),
    maxAi: n(fields["agentBudget.maxAiSharePct"]?.value),
    floor: n(fields["agentBudget.metaFloorEur"]?.value),
    ai: n(fields["agentBudget.split.aiDailyEur"]?.value),
    meta: n(fields["agentBudget.split.metaDailyEur"]?.value),
    at: fields["agentBudget.split.decidedAt"]?.value as string | null | undefined,
  }));
  const total = f.total ?? 0;
  const decided = f.ai != null || f.meta != null;
  const ai = f.ai ?? 0;
  const meta = f.meta ?? 0;
  const scale = Math.max(total, ai + meta, 1);
  const pct = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  const rest = Math.max(0, total - ai - meta);

  return (
    <section className="ads-split" aria-label="Répartition du budget">
      <header className="ads-split__head">
        <div>
          <span className="ads-split__eyebrow">Budget quotidien</span>
          <strong className="ads-split__total">{eur(f.total)}</strong>
        </div>
        <span className="ads-split__when">
          {decided && f.at ? `Répartition décidée par l'agent le ${new Date(f.at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" })}` : "L'agent n'a pas encore réparti le budget."}
        </span>
      </header>
      <div className="ads-split__bar" role="img" aria-label={`Meta ${eur(meta)}, IA ${eur(ai)} sur ${eur(f.total)} par jour`}>
        {meta > 0 && <span className="ads-split__meta" style={{ width: pct(meta) }} />}
        {ai > 0 && <span className="ads-split__ai" style={{ width: pct(ai) }} />}
        {f.floor != null && f.floor > 0 && <span className="ads-split__floor" style={{ left: pct(f.floor) }} title={`Plancher Meta : ${eur(f.floor)}`} />}
      </div>
      <dl className="ads-split__legend">
        <div>
          <dt>
            <i className="ads-split__key ads-split__key--meta" />
            Meta
          </dt>
          <dd>{decided ? `${eur(meta)} / jour` : "—"}</dd>
        </div>
        <div>
          <dt>
            <i className="ads-split__key ads-split__key--ai" />
            IA (génération, analyse)
          </dt>
          <dd>{decided ? `${eur(ai)} / jour` : "—"}</dd>
        </div>
        {decided && rest > 0.005 && (
          <div>
            <dt>
              <i className="ads-split__key" />
              Non engagé
            </dt>
            <dd>{eur(rest)} / jour</dd>
          </div>
        )}
        <div>
          <dt>Garde-fous</dt>
          <dd>
            Meta jamais sous {eur(f.floor)} · IA au plus {f.maxAi ?? "—"} %
          </dd>
        </div>
      </dl>
    </section>
  );
}

export default BudgetSplit;
