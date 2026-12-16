import type { AdminViewServerProps } from "payload";

import { hasAdminRole } from "@/core/access";
import { AnalyticsPage } from "@/modules/analytics/admin/AnalyticsPage";
import { ForecastEditor } from "@/modules/analytics/admin/ForecastEditor";
import { scenarioFromDoc, type ForecastBase, type ForecastScenario } from "@/modules/analytics/lib/forecast";
import { loadForecastBase } from "@/modules/analytics/lib/forecast-load";

/**
 * Écran « Analyses → Prévisionnel » (/admin/analyses/previsionnel, 14/12/2026).
 *
 * Le serveur lit le point de départ dans les données réelles (clients gagnés,
 * essais, moyenne des dépenses) et les scénarios enregistrés ; le navigateur
 * recalcule à chaque modification (lib/forecast.ts) et enregistre dans la
 * collection `forecasts`.
 */
export default async function ForecastView(view: AdminViewServerProps) {
  const { payload, user } = view.initPageResult.req;
  let base: ForecastBase | null = null;
  let scenarios: ForecastScenario[] = [];
  if (hasAdminRole(user)) {
    const [b, docs] = await Promise.all([
      loadForecastBase(payload),
      payload.find({ collection: "forecasts", sort: "createdAt", pagination: false, depth: 0, overrideAccess: true }),
    ]);
    base = b;
    scenarios = (docs.docs as unknown as Record<string, unknown>[]).map(scenarioFromDoc);
  }
  return (
    <AnalyticsPage view={view} page="previsionnel" title="Prévisionnel">
      {base && <ForecastEditor base={base} initial={scenarios} />}
    </AnalyticsPage>
  );
}
