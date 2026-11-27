import { NextResponse } from "next/server";

import { isDirection } from "@/core/access";
import { adminRequest } from "@/modules/ads/lib/route-auth";
import { DIRECTION_MARK } from "@/modules/ai-team/lib/notebook";
import { askAgent, ChatError } from "@/modules/ai-team/lib/chat";

/**
 * La conversation de la direction avec un agent de l'équipe IA (chef ou sous-agent), qui peut changer ses tâches.
 *
 * POST { member, text, wholeTeam? } → la réponse (gardée avec le message), et ce qui a changé (`noted`).
 * POST { dropRule } → retire une consigne de la direction.
 * Réservée à la direction (super-admin ET direction@).
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  const auth = await adminRequest(req, isDirection, "reserve-direction");
  if ("response" in auth) return auth.response;
  const { payload, user } = auth;
  const body = (await req.json().catch(() => ({}))) as { member?: unknown; text?: unknown; wholeTeam?: unknown; dropRule?: unknown };
  if (body.dropRule != null) {
    const id = String(body.dropRule);
    const note = (await payload.findByID({ collection: "ai-team-notes", id, depth: 0, overrideAccess: true }).catch(() => null)) as { reason?: string | null; history?: { at: string; change: string; reason?: string | null }[] | null } | null;
    if (!note || note.reason !== DIRECTION_MARK) return NextResponse.json({ error: "Consigne introuvable." }, { status: 404 });
    const history = [...(note.history ?? []).map((h) => ({ at: h.at, change: h.change, reason: h.reason ?? null })), { at: new Date().toISOString(), change: "🗑️ Retirée par la direction", reason: null }];
    await payload.update({ collection: "ai-team-notes", id, data: { status: "terminee", history } as never, overrideAccess: true });
    return NextResponse.json({ ok: true });
  }
  try {
    const r = await askAgent(payload, { memberKey: String(body.member ?? ""), text: String(body.text ?? ""), userId: user.id, wholeTeam: body.wholeTeam === true });
    return NextResponse.json(r);
  } catch (e) {
    if (e instanceof ChatError) return NextResponse.json({ error: e.message }, { status: 400 });
    payload.logger.error(`[équipe IA] conversation : ${e instanceof Error ? e.message : String(e)}`);
    return NextResponse.json({ error: "La réponse n'a pas pu être obtenue. Réessayez dans un instant." }, { status: 502 });
  }
}
