import type { Payload } from "payload";

import { billingStartOf } from "@/modules/analytics/lib/billing";
import { ONE_OFF_POSTES, expensesByMonth, type Expense } from "@/modules/analytics/lib/expenses";
import { loadExpenses } from "@/modules/analytics/lib/expenses-load";
import { addMonths, monthLabel, monthOf, type ActualMonth, type BaseClient, type BaseCost, type BaseProspect, type ForecastBase } from "@/modules/analytics/lib/forecast";
import { buildRevenueHistory, type HistoryMonth } from "@/modules/analytics/lib/revenue-history";
import { loadRevenueSources, type RevenueSources } from "@/modules/analytics/lib/revenue-load";
import { PHASE_DE_TEST_KEY } from "@/modules/marketing/lib/journey";
import { billingFactor, effectiveUnitPrice, licenceLinesOf } from "@/modules/partner/lib/pricing";

/**
 * Le point de départ du prévisionnel, lu dans les données réelles (voir
 * forecast.ts) : les clients gagnés et leurs licences, les essais et les
 * signatures en cours, la moyenne des dépenses par poste sur les 3 derniers
 * mois complets, et ces 3 mois tels qu'ils se sont passés.
 */

/** Les mois complets sur lesquels se prend la moyenne des coûts. */
export const COST_WINDOW_MONTHS = 3;

type ClientLike = RevenueSources["clients"][number];

/** Licences HT par mois d'une fiche (remises et paiement annuel compris). */
export const monthlyLicencesHT = (c: Pick<ClientLike, "licences" | "billingPeriod">): number =>
  Math.round(licenceLinesOf(c.licences).reduce((s, l) => s + l.qty * effectiveUnitPrice(l), 0) * billingFactor(c.billingPeriod) * 100) / 100;

/** La moyenne mensuelle par poste sur `months`, sans les postes ponctuels. Pure. */
export function averageCosts(expenses: Expense[], months: string[]): BaseCost[] {
  const byMonth = expensesByMonth(expenses);
  const sums = new Map<string, number>();
  for (const m of months) {
    for (const [poste, v] of Object.entries(byMonth.get(m)?.byPoste ?? {})) {
      if (ONE_OFF_POSTES.includes(poste)) continue;
      sums.set(poste, (sums.get(poste) ?? 0) + v);
    }
  }
  return [...sums]
    .map(([poste, total]) => ({ poste, monthly: Math.round((total / months.length) * 100) / 100 }))
    .filter((c) => c.monthly > 0)
    .sort((a, b) => b.monthly - a.monthly);
}

/**
 * Le premier mois facturé d'un client gagné : le démarrage de son abonnement
 * (ou sa date de contrat), avancé à sa première facture si elle arrive plus
 * tôt — Amb-scop, facturé le 09/12/2026 à la main alors que son abonnement
 * Pennylane ne démarre que le 04/01/2027, compte bien en décembre. Sans
 * aucune date : le mois en cours. Pure.
 */
export function firstBilledMonth(start: string | null, invoiceDates: string[], from: string): string {
  const months = [...(start ? [monthOf(start)] : []), ...invoiceDates.map(monthOf)].sort();
  return months[0] ?? from;
}

/**
 * Les mois écoulés, tels qu'ils se sont passés. Un mois facturé dans Pennylane alors que Pennylane n'a pas répondu, ou
 * des dépenses qu'on n'a pas pu lire, sont INCONNUS (null) : les afficher à 0 € faisait croire à un mois sans recettes
 * (16/12/2026). Pure.
 */
export function actualMonths(
  history: Pick<HistoryMonth, "key" | "source" | "total" | "expenses">[],
  window: string[],
  { pennylaneDown, expensesRead }: { pennylaneDown: boolean; expensesRead: boolean },
): ActualMonth[] {
  return window.map((m) => {
    const h = history.find((x) => x.key === m);
    const revenueKnown = h != null && !(h.source === "pennylane" && pennylaneDown);
    return { month: m, revenue: revenueKnown ? h.total : null, costs: expensesRead ? (h?.expenses ?? null) : null };
  });
}

export async function loadForecastBase(payload: Payload, now = new Date()): Promise<ForecastBase> {
  const from = monthOf(now);
  const window = Array.from({ length: COST_WINDOW_MONTHS }, (_, i) => addMonths(from, i - COST_WINDOW_MONTHS));
  const [sources, loaded, runs] = await Promise.all([
    loadRevenueSources(payload),
    loadExpenses(),
    payload
      .find({ collection: "journey-runs", where: { and: [{ status: { in: ["preparation", "en-cours"] } }, { journeyKey: { equals: PHASE_DE_TEST_KEY } }] }, pagination: false, depth: 0, overrideAccess: true, select: { client: true, endDate: true } as never })
      .then((r) => r.docs as unknown as { client?: unknown; endDate?: string | null }[])
      .catch(() => []),
  ]);

  const checks = new Map((sources.report?.checks ?? []).map((c) => [String(c.client.id), c]));
  const clients: BaseClient[] = [];
  const prospects: BaseProspect[] = [];
  const trialEnd = new Map<string, string>();
  for (const r of runs) {
    const id = r.client && typeof r.client === "object" ? String((r.client as { id: unknown }).id) : String(r.client);
    if (r.endDate) trialEnd.set(id, r.endDate);
  }

  for (const c of sources.clients) {
    const mrr = monthlyLicencesHT(c);
    if (mrr <= 0) continue;
    const id = String(c.id);
    const name = c.companyName ?? "Sans nom";
    if (c.clientStatus === "actif") {
      const check = checks.get(id);
      const invoices = (check?.invoices ?? []).filter((i) => i.date && i.state !== "annulee").map((i) => i.date);
      clients.push({ id, name, mrr, start: firstBilledMonth(billingStartOf(c, check), invoices, from), end: c.resiliationDate ? monthOf(c.resiliationDate) : null });
    } else if (c.clientStatus === "en-test") {
      const end = trialEnd.get(id) ?? null;
      // Facturé le mois qui suit la fin de l'essai ; sans date, le mois prochain.
      const month = end ? addMonths(monthOf(end), 1) : addMonths(from, 1);
      prospects.push({ id, name, mrr, status: "en-test", month: month < from ? from : month, trialEnd: end ? end.slice(0, 10) : null });
    } else if (c.clientStatus === "en-signature") {
      const start = c.contractStartDate && monthOf(c.contractStartDate) >= from ? monthOf(c.contractStartDate) : addMonths(from, 1);
      prospects.push({ id, name, mrr, status: "en-signature", month: start, trialEnd: null });
    }
  }

  const history = buildRevenueHistory(sources.legacy, sources.pennylane, now, loaded.expenses);
  const actuals = actualMonths(history.months, window, { pennylaneDown: sources.pennylaneNote != null, expensesRead: loaded.expenses.length > 0 });

  const notes = [sources.pennylaneNote, loaded.note].filter((n): n is string => n != null);
  if (!loaded.expenses.length) notes.push("Aucune dépense lue : les coûts de départ sont vides, ajoutez-les en hypothèses.");

  return {
    from,
    clients: clients.sort((a, b) => b.mrr - a.mrr),
    prospects: prospects.sort((a, b) => b.mrr - a.mrr),
    costs: averageCosts(loaded.expenses, window),
    costWindow: `${monthLabel(window[0])} – ${monthLabel(window.at(-1)!)}`,
    actuals,
    notes,
  };
}
