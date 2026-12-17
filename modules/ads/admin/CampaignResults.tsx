import type { Payload } from "payload";

import { buildCampaignData, type CreativeInfo, type MetricRow } from "@/modules/ads/lib/campaign-results";

import { CampaignResultsView } from "./CampaignResultsView";

/**
 * Campagne › Résultats (refonte du 17/12/2026) : les chiffres jour par jour, une courbe par métrique choisie, et quel
 * visuel apporte quel résultat (lib/campaign-results). Lit les lignes « annonce » de `ad-metrics-daily` écrites par la
 * synchro, et la publication de la campagne pour savoir quelle publicité porte quel visuel. Server component.
 */

type Raw = Record<string, unknown>;

/** Le fichier qui sert de vignette : une image si le visuel en a, sinon sa vidéo en 4:5, 1:1 ou la première. */
function thumbOf(files: Raw[] | undefined): Pick<CreativeInfo, "videoUrl" | "imageUrl"> {
  const list = files ?? [];
  const pick = (kind: string) => ["4x5", "1x1", "9x16"].map((f) => list.find((x) => x.kind === kind && x.format === f)).find(Boolean) ?? list.find((x) => x.kind === kind);
  const image = pick("image");
  const video = pick("video");
  return { imageUrl: image ? String(image.url) : null, videoUrl: video ? String(video.url) : null };
}

const parisDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);

export async function CampaignResults({ payload, data }: { payload: Payload; data?: { id?: number | string; externalId?: string | null; platform?: string | null } | null }) {
  const externalId = data?.externalId;
  const platform = data?.platform || "meta";
  if (!externalId) {
    return <p className="ads-results__empty">Pas encore de résultats : la campagne n&apos;est pas publiée chez la régie (onglet « Diffusion »).</p>;
  }
  const select = { day: true, externalId: true, name: true, spend: true, impressions: true, clicks: true, siteLeads: true, qualifiedLeads: true, won: true } as never;
  const byLevel = (level: string) =>
    payload.find({
      collection: "ad-metrics-daily",
      where: { and: [{ platform: { equals: platform } }, { level: { equals: level } }, { campaignExternalId: { equals: externalId } }] },
      sort: "day",
      pagination: false,
      depth: 0,
      overrideAccess: true,
      select,
    });
  const [rowsRes, campaign] = await Promise.all([
    byLevel("ad"),
    data?.id != null ? payload.findByID({ collection: "ad-campaigns", id: data.id, depth: 0, overrideAccess: true, select: { publication: true } as never }).catch(() => null) : null,
  ]);
  // Google Ads : chiffres de la campagne seulement (Réseau de recherche) — une seule série, la campagne.
  let rows = rowsRes.docs as unknown as MetricRow[];
  if (!rows.length && platform !== "meta") rows = (await byLevel("campaign")).docs as unknown as MetricRow[];
  if (!rows.length) {
    return <p className="ads-results__empty">Pas encore de chiffres : la synchro lit la régie une fois par jour, les premiers arrivent le lendemain de l&apos;activation.</p>;
  }
  const publication = ((campaign as Raw | null)?.publication ?? {}) as { ads?: Record<string, string> };
  const creaIds = [...new Set(Object.keys(publication.ads ?? {}).map((k) => k.split(":")[0]))].filter(Boolean);
  const creas = creaIds.length
    ? ((
        await payload.find({ collection: "ad-creatives", where: { id: { in: creaIds } }, pagination: false, depth: 0, overrideAccess: true, select: { hook: true, angle: true, status: true, files: true } as never })
      ).docs as unknown as Raw[])
    : [];
  const creatives: CreativeInfo[] = creas.map((c) => ({ id: c.id as number, hook: (c.hook as string) ?? null, angle: (c.angle as string) ?? null, status: (c.status as string) ?? null, ...thumbOf(c.files as Raw[] | undefined) }));
  const built = buildCampaignData(rows, publication.ads, creatives, parisDay(new Date()));
  return <CampaignResultsView data={built} noun={platform === "chatgpt" ? "annonce" : "visuel"} />;
}

export default CampaignResults;
