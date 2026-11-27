import type { Payload } from "payload";

/**
 * L'IMAGE PRINCIPALE D'UNE FICHE MÉTIER (décision du 20/11/2026), sur le modèle des articles :
 * la direction la crée dans Claude Design avec le prompt du support (charte « Fiches métiers —
 * C Plein cadre »), puis la dépose dans le tiroir avec son texte alternatif et sa légende.
 * - Elle part dans la médiathèque WordPress et devient l'image principale de la fiche (`metiers`).
 * - La fiche reste en ligne : rien d'autre ne change.
 * - Une fiche sans image n'est jamais bloquée (les fiches de l'équipe partent sans relecture) :
 *   l'image s'ajoute ensuite.
 */

export class JobImageError extends Error {}

const COLL = "job-sheets" as never;

/** Les données de la fiche pour le prompt et les textes pré-remplis (contenu publié, sinon brouillon). */
export async function jobImageContext(doc: Record<string, unknown>) {
  const ch = await import("@/modules/editorial/lib/visual/charte-fiche");
  const acf = (doc.acf && typeof doc.acf === "object" && Object.keys(doc.acf).length ? doc.acf : (doc.draft ?? {})) as Record<string, unknown>;
  const h1 = ch.jobH1(acf, doc.title);
  const ic = (acf.informations_cles ?? {}) as Record<string, unknown>;
  const categorie = String(ic.categorie ?? "").trim() || null;
  const secteur = ch.secteurOf(categorie);
  const keyword = ch.jobImageKeyword(h1);
  return { ch, h1, categorie, secteur, keyword, keyPoints: ch.jobKeyPoints(acf) };
}

export async function setJobImage(payload: Payload, id: string | number, file: { data: Uint8Array; name: string }, o: { alt?: string | null; caption?: string | null } = {}) {
  const doc = (await payload.findByID({ collection: COLL, id, depth: 0, overrideAccess: true }).catch(() => null)) as Record<string, unknown> | null;
  if (!doc) throw new JobImageError("Fiche introuvable.");
  const wpId = Number(doc.wpId);
  if (!wpId) throw new JobImageError("La fiche n'est pas encore dans WordPress : l'image se dépose une fois la fiche publiée.");
  const alt = String(o.alt ?? "").trim();
  const caption = String(o.caption ?? "").trim() || null;
  const { altCaptionError, toCharteWebp, cleanFileName } = await import("@/modules/editorial/lib/visual/webp");
  const bad = altCaptionError(alt, caption);
  if (bad) throw new JobImageError(bad);
  const { webp, converted } = await toCharteWebp(file.data);
  const { fileSlug } = await import("@/modules/editorial/lib/visual/charte");
  const { keyword, h1 } = await jobImageContext(doc);
  const fileName = cleanFileName(file.name, fileSlug(keyword, h1));
  const { setFeaturedImage } = await import("@/modules/editorial/lib/articles/wp-write");
  const { WP_JOB_TYPE } = await import("@/modules/editorial/lib/articles/wp-client");
  const media = await setFeaturedImage(wpId, { data: new Uint8Array(webp), filename: fileName, mime: "image/webp" }, alt, caption ?? undefined, WP_JOB_TYPE);
  await payload.update({
    collection: COLL,
    id,
    overrideAccess: true,
    data: {
      // La date de WordPress suit : sinon le prochain enregistrement du tiroir croirait la fiche modifiée ailleurs.
      wpModified: media.modifiedIso,
      featuredMediaId: media.mediaId,
      featuredImageUrl: media.url,
      imageAlt: alt,
      imageCaption: caption,
      imageMime: "image/webp",
      imageWidth: 1920,
      imageBytes: webp.length,
      imageFile: fileName,
    } as never,
  });
  return { imageUrl: media.url, fileName, converted };
}
