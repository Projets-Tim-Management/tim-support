import { NextResponse } from "next/server";

import { idOf } from "@/core/lib/relations";
import { SITE_URL } from "@/core/lib/email-template";
import { bookingPath } from "@/modules/booking/lib/constants";
import { runToken } from "@/modules/marketing/lib/run-token";
import { authorizeClient } from "@/modules/partner/lib/client-access";
import { mondayChoicesMarkdown } from "@/modules/partner/lib/test-start";
import { startableMondays } from "@/modules/partner/lib/test-start-server";

/**
 * Les liens que les modèles d'e-mail d'une opportunité insèrent (01/12/2026).
 *
 * GET ?clientId=… → {
 *   lienRdv     : {{lien_rdv}}. Le lien externe du partenaire (Calendly…) s'il en a
 *                 réglé un ; sinon SA page de réservation dans le support (un type de
 *                 rendez-vous dont il reçoit, « demo » d'abord), déjà remplie avec le
 *                 contact : le rendez-vous se rattache à la fiche par l'e-mail ;
 *   choixLundi  : {{choix_lundi}}, les lundis démarrables, un lien signé chacun.
 * }
 *
 * Le jeton se signe ici, côté serveur : le secret ne va jamais au navigateur.
 */
export const dynamic = "force-dynamic";

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export async function GET(req: Request) {
  const clientId = new URL(req.url).searchParams.get("clientId");
  const ctx = await authorizeClient<Raw & { id: number | string }>(req, clientId);
  if ("error" in ctx) return NextResponse.json({ error: "forbidden" }, { status: ctx.error });
  const { payload, client } = ctx;
  const partnerId = idOf(client.partner);

  const [partner, types, contact, mondays] = await Promise.all([
    partnerId ? payload.findByID({ collection: "partners", id: partnerId, depth: 0, overrideAccess: true }).catch(() => null) : null,
    payload.find({ collection: "booking-types", where: { active: { equals: true } }, limit: 50, depth: 1, overrideAccess: true }).catch(() => null),
    payload
      .find({ collection: "client-contacts", where: { client: { equals: client.id } }, sort: "createdAt", limit: 1, depth: 0, overrideAccess: true })
      .then((r) => r.docs[0] ?? null)
      .catch(() => null),
    startableMondays(payload),
  ]);

  const external = str(partner?.scheduling?.bookingUrl);
  // Un type de rendez-vous dont reçoit un membre de CE partenaire, la démo d'abord.
  const own = (types?.docs ?? [])
    .filter((t) => (t.hosts ?? []).some((h) => partnerId != null && typeof h === "object" && String(idOf(h.partner)) === String(partnerId)))
    .sort((a, b) => Number(b.slug === "demo") - Number(a.slug === "demo"))[0];

  let lienRdv = external;
  if (!lienRdv && own?.slug) {
    const q = new URLSearchParams(
      Object.entries({ prenom: contact?.firstName, nom: contact?.lastName, email: client.email, societe: client.companyName }).flatMap(([k, v]) => (str(v) ? [[k, str(v)!]] : [])),
    );
    lienRdv = `${SITE_URL}${bookingPath(own.slug)}${q.size ? `?${q}` : ""}`;
  }

  const choixLundi = mondayChoicesMarkdown(`${SITE_URL}/demarrage/${runToken("demarrage", client.id)}`, mondays);
  return NextResponse.json({ lienRdv, choixLundi });
}
