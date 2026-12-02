import { NextResponse } from "next/server";

import { hasAdminRole } from "@/core/access";
import { unsubscribeHeaders, unsubscribeUrl } from "@/core/lib/email-suppression";
import { payloadClient } from "@/core/payload-client";
import { renderDesign } from "@/modules/marketing/lib/email-design/render";
import { normalizeDesign } from "@/modules/marketing/lib/email-design/types";
import { formatFrom, isEmailAddress, MAX_TEST_TO } from "@/modules/marketing/lib/mass-email";
import { availableSenders, pickSender } from "@/modules/marketing/lib/mass-email-server";

/**
 * L'e-mail de test d'un design, depuis l'aperçu de l'éditeur (03/12/2026).
 *
 * GET                                        → les administrateurs du support (destinataires proposés) ;
 * POST { design, subject, preheader, to[] }  → le design EN COURS (même non enregistré) envoyé
 *                                              à ces adresses, objet précédé de « [Test] ».
 *
 * Même rendu que l'envoi réel, prénom du destinataire compris quand on le connaît.
 * Réservé aux admins ; dix adresses au plus : c'est un test, pas une campagne.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;


type Admin = { email: string; name: string; firstName: string | null };

async function context(req: Request) {
  const payload = await payloadClient();
  const { user } = await payload.auth({ headers: req.headers });
  if (!user || !hasAdminRole(user)) return { payload, user: null, admins: [] as Admin[] };
  const users = await payload.find({ collection: "users", limit: 500, depth: 0, overrideAccess: true, pagination: false }).catch(() => null);
  const admins = (users?.docs ?? [])
    .filter((u) => hasAdminRole(u) && typeof u.email === "string" && u.email.includes("@"))
    .map((u) => {
      const x = u as { email: string; firstName?: string | null; lastName?: string | null };
      return { email: x.email.trim().toLowerCase(), name: [x.firstName, x.lastName].filter(Boolean).join(" ") || x.email, firstName: x.firstName?.trim() || null };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return { payload, user: user as { email?: string | null }, admins };
}

export async function GET(req: Request) {
  const { user, admins } = await context(req);
  if (!user) return NextResponse.json({ error: "Réservé aux administrateurs." }, { status: 403 });
  return NextResponse.json({ admins: admins.map(({ email, name }) => ({ email, name })) });
}

export async function POST(req: Request) {
  const { payload, user, admins } = await context(req);
  if (!user) return NextResponse.json({ error: "Réservé aux administrateurs." }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { design?: unknown; subject?: string; preheader?: string; to?: unknown } | null;
  const design = normalizeDesign(body?.design);
  if (!design.blocks.length) return NextResponse.json({ error: "Le design est vide." }, { status: 400 });
  const to = [...new Set((Array.isArray(body?.to) ? body.to : []).map((e) => String(e).trim().toLowerCase()).filter(isEmailAddress))];
  if (!to.length) return NextResponse.json({ error: "Indiquez au moins une adresse valide." }, { status: 400 });
  if (to.length > MAX_TEST_TO) return NextResponse.json({ error: `${MAX_TEST_TO} adresses au plus pour un test.` }, { status: 400 });

  const list = await availableSenders();
  const sender = pickSender(list, null, user.email) ?? list[0] ?? null;
  if (!sender) return NextResponse.json({ error: "Aucune adresse d'expédition n'est utilisable (Brevo)." }, { status: 409 });
  const from = formatFrom(sender.email, null, sender.name);
  const subject = `[Test] ${String(body?.subject ?? "").trim() || "Design d'e-mail"}`.slice(0, 200);
  const firstNames = new Map(admins.map((a) => [a.email, a.firstName]));

  const sent: string[] = [];
  const failed: string[] = [];
  for (const email of to) {
    const mail = renderDesign(design, { subject, preheader: String(body?.preheader ?? ""), firstName: firstNames.get(email) ?? null, recipientEmail: email, unsubscribeUrl: unsubscribeUrl(email) });
    try {
      await payload.sendEmail({ to: email, from, replyTo: sender.email, subject: mail.subject, html: mail.html, text: mail.text, headers: { ...unsubscribeHeaders(email), "X-Mailin-Tag": "design-test" } });
      sent.push(email);
    } catch (err) {
      payload.logger.error(`[designs e-mail] test non parti vers ${email} : ${err}`);
      failed.push(email);
    }
  }
  return NextResponse.json({ sent, failed, from: sender.email });
}
