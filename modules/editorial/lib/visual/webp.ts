/**
 * Ce que partagent les images principales des articles et des fiches métier (20/11/2026) :
 * le contrôle du texte alternatif et de la légende, et la mise au format de la charte.
 */

/** Rend le message d'erreur, ou null si l'alt et la légende sont bons. Pur (testé). */
export function altCaptionError(alt: string, caption?: string | null): string | null {
  if (!alt.trim()) return "Le texte alternatif est obligatoire (celui que donne Claude Design).";
  if (alt.trim().length > 125) return "Texte alternatif trop long : 125 caractères au plus.";
  if (/\b(ia|intelligence artificielle|g[ée]n[ée]r[ée]e? par|claude|chatgpt|midjourney)\b/i.test(`${alt} ${caption ?? ""}`)) return "Aucune mention d'IA ou d'outil de génération dans le texte alternatif ni la légende.";
  return null;
}

/**
 * Un WebP déjà conforme (1920 × 1080, moins de 200 Ko) part TEL QUEL ; sinon il est converti
 * (WebP 1920 × 1080, qualité 82, métadonnées retirées sauf le copyright).
 */
export async function toCharteWebp(data: Uint8Array): Promise<{ webp: Buffer; converted: boolean }> {
  const sharp = (await import("sharp")).default;
  const input = Buffer.from(data);
  const meta = await sharp(input).metadata();
  const ready = meta.format === "webp" && meta.width === 1920 && meta.height === 1080 && input.length < 200_000;
  if (ready) return { webp: input, converted: false };
  const webp = await sharp(input).rotate().resize(1920, 1080, { fit: "cover", position: "attention" }).webp({ quality: 82 }).withExif({ IFD0: { Copyright: "TIM Management" } }).toBuffer();
  return { webp, converted: true };
}

/** Le nom donné par Claude Design s'il est propre (slug, 60 caractères au plus), sinon `fallback`. Pur (testé). */
export function cleanFileName(given: string, fallback: string): string {
  const g = given.toLowerCase().replace(/\.[a-z0-9]+$/, "");
  return `${/^[a-z0-9]+(-[a-z0-9]+)+$/.test(g) && g.length <= 60 ? g : fallback}.webp`;
}
