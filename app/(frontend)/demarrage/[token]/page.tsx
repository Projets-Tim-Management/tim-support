import type { Metadata } from "next";

import { payloadClient } from "@/core/payload-client";
import { readRunToken } from "@/modules/marketing/lib/run-token";
import { findOpenRun } from "@/modules/marketing/lib/send";
import { startableMondays } from "@/modules/partner/lib/test-start-server";

import MondayForm from "./MondayForm";

/**
 * Où mène un lundi cliqué dans l'e-mail « choisissez votre lundi » (01/12/2026).
 *
 * Le lundi cliqué arrive présélectionné, les autres restent cliquables ; rien
 * n'est enregistré avant « Confirmer » (voir api/demarrage).
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Votre phase de test — TIM Management", robots: { index: false, follow: false } };

const Message = ({ title, text }: { title: string; text: string }) => (
  <main className="mx-auto max-w-lg px-6 py-20 text-center">
    <h1 className="text-xl font-bold text-foreground">{title}</h1>
    <p className="mt-3 text-sm text-muted">{text}</p>
  </main>
);

export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ date?: string }> }) {
  const [{ token }, { date }] = await Promise.all([params, searchParams]);
  const clientId = readRunToken("demarrage", token);
  const payload = await payloadClient();
  const client = clientId
    ? ((await payload.findByID({ collection: "partner-clients", id: clientId, depth: 0, overrideAccess: true }).catch(() => null)) as { id: number; companyName?: string | null } | null)
    : null;
  if (!client) return <Message title="Ce lien n'est plus valable" text="Répondez directement à notre e-mail, on lit tout." />;

  if (await findOpenRun(payload, client.id)) {
    return <Message title="Votre phase de test est déjà programmée" text="Pour changer de date, répondez simplement à notre e-mail." />;
  }

  const mondays = await startableMondays(payload);
  return <MondayForm token={token} company={client.companyName ?? null} mondays={mondays} suggested={mondays.includes(date ?? "") ? date! : null} />;
}
