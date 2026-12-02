import { NextResponse } from "next/server";

import { cronGuard } from "@/core/lib/cron-guard";
import { payloadClient } from "@/core/payload-client";
import { tickCampaigns } from "@/modules/marketing/lib/mass-email-queue";

/**
 * Le réveil de l'e-mail de masse (toutes les 5 minutes, voir vercel.json) : un
 * lot pour chaque campagne en cours d'envoi (voir lib/mass-email-queue.ts). Sans
 * campagne en cours, une seule requête légère en base, rien d'autre.
 *
 * Déclenché par Vercel Cron, qui ajoute « Authorization: Bearer <CRON_SECRET> ».
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;
  const payload = await payloadClient();
  const r = await tickCampaigns(payload);
  if (r.campaigns) payload.logger.info(`[cron] e-mail de masse : ${r.campaigns} campagne(s) en cours, ${r.sent} envoyé(s).`);
  return NextResponse.json({ ok: true, ...r });
}
