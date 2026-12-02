import { NextResponse } from "next/server";

import { hasAdminRole } from "@/core/access";
import { payloadClient } from "@/core/payload-client";
import { DesignWriterError, generateDesign } from "@/modules/marketing/lib/email-design/generate-server";

/**
 * POST { brief } — « Générer avec Claude » dans l'éditeur de designs
 * d'e-mail (03/12/2026) : le design composé revient à l'écran, rien n'est
 * enregistré. Réservé aux admins ; le coût de l'appel est renvoyé pour être affiché.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_BRIEF = 6000;

export async function POST(req: Request) {
  const payload = await payloadClient();
  const { user } = await payload.auth({ headers: req.headers });
  if (!hasAdminRole(user)) return NextResponse.json({ error: "Réservé aux administrateurs." }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { brief?: string } | null;
  const brief = String(body?.brief ?? "").trim().slice(0, MAX_BRIEF);
  if (brief.length < 10) return NextResponse.json({ error: "Décrivez en quelques mots ce que l'e-mail doit annoncer." }, { status: 400 });

  try {
    return NextResponse.json(await generateDesign(payload, brief));
  } catch (err) {
    if (err instanceof DesignWriterError) return NextResponse.json({ error: err.message }, { status: 422 });
    payload.logger.error(`[designs e-mail] génération Claude échouée : ${err}`);
    return NextResponse.json({ error: "Claude n'a pas pu composer l'e-mail. Réessayez dans un instant." }, { status: 502 });
  }
}
