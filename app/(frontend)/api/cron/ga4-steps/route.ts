import { NextResponse } from "next/server";

import { payloadClient } from "@/core/payload-client";
import { sendGoogleConversions } from "@/modules/ads/lib/google-conversions";
import { resumeGa4 } from "@/modules/analytics/lib/ga4-mp";

/**
 * Toutes les heures : la reprise des étapes commerciales à envoyer à GA4
 * (plan de mesure, phase 2.2 — voir modules/analytics/lib/ga4-mp.ts) : les
 * étapes notées mais pas encore parties — envoi en échec, signature qui
 * attendait son CA payé, réservation abandonnée. Puis les leads qualifiés et
 * signés renvoyés à Google Ads (lib/google-conversions). Hors production, rien.
 *
 * Déclenché par Vercel Cron : « Authorization: Bearer <CRON_SECRET> ».
 */
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const payload = await payloadClient();
  const r = await resumeGa4(payload);
  if (r.checked) payload.logger.info(`[cron] GA4 : ${r.checked} étape(s) vue(s), ${r.sent} envoyée(s), ${r.waiting} en attente du CA payé, ${r.failed} en échec`);
  // Les mêmes étapes, renvoyées à Google Ads par le gclid du clic (14/12/2026). Une erreur ici n'empêche pas GA4.
  const google = await sendGoogleConversions(payload).catch((e) => (payload.logger.error(`[google ads] conversions : ${(e as Error).message}`), null));
  if (google?.active && (google.sent || google.failed)) payload.logger.info(`[cron] Google Ads : ${google.sent} conversion(s) envoyée(s), ${google.skipped} écartée(s), ${google.failed} en échec`);
  return NextResponse.json({ ok: true, ...r, google: google && { sent: google.sent, skipped: google.skipped, failed: google.failed } });
}
