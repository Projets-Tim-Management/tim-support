import type { Payload } from "payload";

import type { ClientDoc, PartnerDoc } from "@/modules/analytics/lib/billing";
import { splitServices, type AxonautLine } from "@/modules/analytics/lib/axonaut";
import type { LegacyInvoice, PennylaneInvoice } from "@/modules/analytics/lib/revenue-history";
import type { BillingReport } from "@/modules/partner/lib/billing-check";
import { billingPeriodMonths } from "@/modules/partner/lib/billing-period";
import { loadBillingReport } from "@/modules/partner/lib/billing-report";
import { isPennylaneConfigured, pennylaneErrorMessage } from "@/modules/partner/lib/pennylane";

/**
 * Ce que facture TIM, chargé une fois pour les écrans qui le lisent
 * (Facturation, Prévisionnel) : les fiches, les partenaires, l'historique
 * Axonaut et le rapprochement Pennylane, ramenés aux factures par mois.
 *
 * Pennylane est un plus : sans token ou en panne, `report` est nul et
 * `pennylaneNote` dit pourquoi — les écrans vivent alors sur les fiches.
 */
export type RevenueSources = {
  clients: ClientDoc[];
  partners: PartnerDoc[];
  report: BillingReport | null;
  pennylaneNote: string | null;
  legacy: LegacyInvoice[];
  pennylane: PennylaneInvoice[];
  /** Le facturé d'avant Pennylane, HT par mois « AAAA-MM ». */
  legacyInvoiced: Map<string, number>;
};

export async function loadRevenueSources(payload: Payload): Promise<RevenueSources> {
  const [clients, partners, axonaut] = await Promise.all([
    payload.find({
      collection: "partner-clients",
      limit: 5000,
      depth: 0,
      draft: true,
      overrideAccess: true,
      select: {
        companyName: true,
        clientStatus: true,
        contractStartDate: true,
        resiliationDate: true,
        partner: true,
        paymentMethod: true,
        billingPeriod: true,
        licences: true,
        history: true,
      } as never,
    }),
    payload.find({
      collection: "partners",
      limit: 1000,
      depth: 0,
      overrideAccess: true,
      select: { displayName: true, commissionRate: true } as never,
    }),
    payload.find({
      collection: "axonaut-invoices",
      pagination: false,
      depth: 0,
      overrideAccess: true,
      select: { month: true, client: true, clientName: true, recurringHT: true, servicesHT: true, lines: true } as never,
    }),
  ]);

  let report: BillingReport | null = null;
  let pennylaneNote: string | null = null;
  if (!isPennylaneConfigured()) {
    pennylaneNote = "Pennylane n'est pas connecté : factures, impayés et conformité ne sont pas disponibles.";
  } else {
    try {
      report = await loadBillingReport(payload);
    } catch (err) {
      pennylaneNote = `${pennylaneErrorMessage(err)} Les chiffres ci-dessous viennent des fiches seules.`;
    }
  }

  const docs = clients.docs as ClientDoc[];
  // Le nom de la fiche plutôt que celui de la facture (« Pro11 » et « Groupe Viriate Services » sont un seul client).
  const nameOf = new Map(docs.map((c) => [String(c.id), c.companyName ?? "—"]));
  const legacy: LegacyInvoice[] = (axonaut.docs as unknown as (LegacyInvoice & { lines?: AxonautLine[] | null })[]).map(({ lines, ...i }) => ({
    ...i,
    clientName: (i.client != null && nameOf.get(String(i.client))) || i.clientName,
    setupHT: splitServices(lines ?? [], i.servicesHT).setupHT,
  }));
  const legacyInvoiced = new Map<string, number>();
  for (const i of legacy) legacyInvoiced.set(i.month, (legacyInvoiced.get(i.month) ?? 0) + i.recurringHT + i.servicesHT);
  // Une facture trimestrielle est lissée sur ses trois mois, d'après la périodicité de la fiche.
  const periodOf = new Map(docs.map((c) => [String(c.id), billingPeriodMonths(c.billingPeriod)]));
  const pennylane: PennylaneInvoice[] = (report?.checks ?? []).flatMap((c) =>
    c.invoices
      .filter((i) => i.date && i.state !== "annulee")
      .map((i) => ({ date: i.date, amountHT: i.amountHT, client: c.client.id, clientName: c.client.name, months: periodOf.get(String(c.client.id)) ?? 1 })),
  );

  return { clients: docs, partners: partners.docs as PartnerDoc[], report, pennylaneNote, legacy, pennylane, legacyInvoiced };
}
