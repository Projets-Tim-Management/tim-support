import { NextResponse } from "next/server";

import { hasAdminRole } from "@/core/access";
import { payloadClient } from "@/core/payload-client";

/**
 * GET — le prompt du visuel d'une fiche métier pour Claude Design (charte « Fiches métiers — C
 * Plein cadre », 20/11/2026) : le texte de la direction, bloc « À REMPLIR » rempli avec le H1, le
 * métier, le secteur (la couleur, d'après la catégorie de la fiche), le mot-clé et les points
 * clés. Rend aussi le texte alternatif, la légende et le nom de fichier suggérés. Réservé aux
 * administrateurs.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const payload = await payloadClient();
  const { user } = await payload.auth({ headers: req.headers });
  if (!hasAdminRole(user)) return NextResponse.json({ error: "Réservé aux administrateurs." }, { status: 403 });
  const { id } = await params;
  const doc = (await payload.findByID({ collection: "job-sheets" as never, id, depth: 0, overrideAccess: true }).catch(() => null)) as Record<string, unknown> | null;
  if (!doc) return NextResponse.json({ error: "Fiche introuvable." }, { status: 404 });
  const { jobImageContext } = await import("@/modules/editorial/lib/jobs/image");
  const { fileSlug } = await import("@/modules/editorial/lib/visual/charte");
  const { ch, h1, categorie, secteur, keyword, keyPoints } = await jobImageContext(doc);
  return NextResponse.json({
    prompt: ch.buildJobImagePrompt({ h1, secteur, categorie, keyword, keyPoints }),
    secteur,
    suggestions: { alt: ch.jobAltText(secteur, h1), caption: ch.jobCaption(h1), fileName: `${fileSlug(keyword, h1)}.webp` },
  });
}
