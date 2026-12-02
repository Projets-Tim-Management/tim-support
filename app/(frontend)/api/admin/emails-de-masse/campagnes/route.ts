import { NextResponse } from "next/server";

import { hasAdminRole } from "@/core/access";
import { payloadClient } from "@/core/payload-client";
import { reputationCounts } from "@/modules/marketing/lib/mass-email-pacing";
import type { CampaignMessage } from "@/modules/marketing/lib/mass-email-queue";
import { computeCampaignStats } from "@/modules/marketing/lib/mass-email-stats";
import { getTaggedEvents } from "@/modules/support/lib/brevo";

/**
 * Campagnes d'e-mail de masse envoyées (onglet « Campagnes envoyées »).
 *
 * GET           → les 100 dernières campagnes (ce que la base sait : objet,
 *                 date, expéditeur, nombre d'envois)
 * GET ?id=…     → les statistiques de l'une d'elles, lues chez Brevo par son
 *                 tag : délivrés, ouvertures, clics par lien, détail par personne
 * POST { id, action: "pause" | "resume" } → suspend ou reprend une campagne en
 *                 cours d'envoi par lots (03/12/2026, voir lib/mass-email-queue.ts)
 *
 * Les chiffres ne sont pas copiés en base : ils bougent pendant des jours (une
 * ouverture la semaine suivante), on les lit donc à chaque consultation.
 * Brevo garde 90 jours d'historique ; au-delà, seuls les envois restent.
 */
export const dynamic = "force-dynamic";

type Campaign = {
  id: number | string;
  subject?: string;
  sentAt?: string;
  tag?: string;
  fromEmail?: string;
  withSignature?: boolean;
  templateLabel?: string;
  sentCount?: number;
  suppressedCount?: number;
  failedCount?: number;
  status?: string;
  pausedReason?: string | null;
  recipients?: { email: string; status: string }[];
  message?: CampaignMessage | null;
};

export async function GET(req: Request) {
  const payload = await payloadClient();
  const { user } = await payload.auth({ headers: req.headers });
  if (!user || !hasAdminRole(user)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const id = new URL(req.url).searchParams.get("id");

  if (!id) {
    const res = await payload
      .find({ collection: "mass-email-campaigns", sort: "-sentAt", limit: 100, depth: 0, overrideAccess: true })
      .catch(() => null);
    // La liste des destinataires et le message figé restent côté serveur ; l'écran n'en garde que l'avancement.
    const campaigns = ((res?.docs ?? []) as Campaign[]).map((c) => ({
      id: c.id,
      subject: c.subject,
      sentAt: c.sentAt,
      tag: c.tag,
      fromEmail: c.fromEmail,
      withSignature: c.withSignature,
      templateLabel: c.templateLabel,
      sentCount: c.sentCount,
      suppressedCount: c.suppressedCount,
      failedCount: c.failedCount,
      status: c.status,
      pausedReason: c.pausedReason,
      total: c.recipients?.length ?? 0,
      pending: c.recipients?.filter((x) => x.status === "pending").length ?? 0,
    }));
    return NextResponse.json({ campaigns });
  }

  const c = (await payload
    .findByID({ collection: "mass-email-campaigns", id, depth: 0, overrideAccess: true })
    .catch(() => null)) as Campaign | null;
  if (!c?.tag) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const sentTo = (c.recipients ?? []).filter((r) => r.status === "sent").map((r) => r.email);
  try {
    const events = await getTaggedEvents(c.tag);
    const ageDays = c.sentAt ? (Date.now() - Date.parse(c.sentAt)) / 86_400_000 : 0;
    return NextResponse.json({ stats: computeCampaignStats(events, sentTo), expired: ageDays > 90 });
  } catch (err) {
    payload.logger.error(`[e-mail de masse] statistiques de ${c.tag} illisibles : ${err}`);
    return NextResponse.json({ error: "Statistiques Brevo indisponibles pour le moment." }, { status: 502 });
  }
}

export async function POST(req: Request) {
  const payload = await payloadClient();
  const { user } = await payload.auth({ headers: req.headers });
  if (!user || !hasAdminRole(user)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { id?: number | string; action?: string } | null;
  const c = body?.id != null ? ((await payload.findByID({ collection: "mass-email-campaigns", id: body.id, depth: 0, overrideAccess: true }).catch(() => null)) as Campaign | null) : null;
  if (!c) return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });

  // Suspendre : plus aucun lot ne part. Reprendre : les adresses encore en attente partent aux prochains réveils.
  if (body?.action === "pause" && c.status === "envoi") {
    await payload.update({ collection: "mass-email-campaigns", id: c.id, data: { status: "suspendue", pausedReason: "Suspendue à la main." } as never, overrideAccess: true });
    return NextResponse.json({ ok: true, status: "suspendue" });
  }
  if (body?.action === "resume" && c.status === "suspendue") {
    // Le point de départ de l'arrêt automatique : les rejets et plaintes déjà connus ne comptent plus,
    // seule la suite est jugée. Sans Brevo, pas de reprise : elle serait jugée sur un compte faux.
    const sentTo = (c.recipients ?? []).filter((r) => r.status === "sent").map((r) => r.email);
    const counts = c.tag && sentTo.length ? await getTaggedEvents(c.tag, 7).then((events) => reputationCounts(events, sentTo)).catch(() => null) : { bounced: 0, spam: 0 };
    if (!counts) return NextResponse.json({ error: "Brevo ne répond pas : réessayez dans un instant." }, { status: 502 });
    const message = c.message ? { ...c.message, baseline: { sent: sentTo.length, ...counts } } : c.message;
    await payload.update({ collection: "mass-email-campaigns", id: c.id, data: { status: "envoi", pausedReason: null, message } as never, overrideAccess: true });
    return NextResponse.json({ ok: true, status: "envoi" });
  }
  return NextResponse.json({ error: "Cette action ne s'applique pas à l'état de la campagne." }, { status: 409 });
}
