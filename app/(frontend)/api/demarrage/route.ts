import { NextResponse } from "next/server";

import { payloadClient } from "@/core/payload-client";
import { readRunToken } from "@/modules/marketing/lib/run-token";
import { findOpenRun } from "@/modules/marketing/lib/send";
import { TEST_START_STEP, mondayLabel } from "@/modules/partner/lib/test-start";
import { startableMondays } from "@/modules/partner/lib/test-start-server";

/**
 * Le lundi de démarrage choisi par le prospect, depuis l'e-mail (01/12/2026).
 *
 * POST { token, date } — le jeton signé désigne l'opportunité, jamais un
 * identifiant reçu. L'écriture ne se fait qu'ici, au clic sur « Confirmer » :
 * un filtre de messagerie qui ouvre le lien ne choisit rien.
 *
 * Le choix devient une tâche prioritaire sur la fiche, à l'échéance du jour :
 * c'est à l'équipe de lancer la phase de test à cette date (la fenêtre de
 * démarrage prépare les étapes d'avant-test). Changer d'avis met à jour la même
 * tâche tant qu'elle n'est pas faite, plutôt que d'en empiler une seconde.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { token?: string; date?: string } | null;
  const clientId = readRunToken("demarrage", body?.token);
  if (!clientId) return NextResponse.json({ error: "invalid_token" }, { status: 403 });

  const payload = await payloadClient();
  const client = (await payload.findByID({ collection: "partner-clients", id: clientId, depth: 0, overrideAccess: true }).catch(() => null)) as { id: number } | null;
  if (!client) return NextResponse.json({ error: "invalid_token" }, { status: 403 });

  if (await findOpenRun(payload, client.id)) return NextResponse.json({ error: "already_started" }, { status: 409 });
  const date = String(body?.date ?? "");
  if (!(await startableMondays(payload)).includes(date)) return NextResponse.json({ error: "unavailable" }, { status: 400 });

  const label = mondayLabel(date);
  const data = {
    title: `Démarrer la phase de test le ${label} (choisi par le client)`,
    content: `Le client a choisi depuis l'e-mail de démarrer sa phase de test le ${label} (${date}). Lancez-la avec cette date : « Démarrer la phase de test » sur la fiche.`,
    dueDate: new Date().toISOString(),
    highPriority: true,
  };
  const open = await payload.find({
    collection: "client-activities",
    where: { and: [{ client: { equals: client.id } }, { journeyStep: { equals: TEST_START_STEP } }, { done: { not_equals: true } }] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });

  try {
    if (open.docs[0]) {
      await payload.update({ collection: "client-activities", id: open.docs[0].id, data: data as never, overrideAccess: true });
    } else {
      await payload.create({
        collection: "client-activities",
        data: { ...data, client: client.id, type: "tache", taskKind: "a-faire", journeyStep: TEST_START_STEP, occurredAt: new Date().toISOString() } as never,
        overrideAccess: true,
      });
    }
  } catch (e) {
    payload.logger.error(`[démarrage] choix du ${date} non enregistré (client ${client.id}) : ${e}`);
    return NextResponse.json({ error: "save_failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, label });
}
