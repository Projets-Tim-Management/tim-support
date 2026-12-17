import type { Payload } from "payload";

/**
 * Ce qui attend la direction sur Google Ads et ChatGPT Ads (17/12/2026) : les demandes ouvertes de Thomas (Google
 * Ads) et Sarah (ChatGPT Ads) dans « Mes tâches ». Leurs agents ne changent rien chez la régie : budgets, mots-clés et
 * annonces se changent dans la console, par la direction. C'est donc ce que montrent les onglets Google Ads et
 * ChatGPT Ads de « À valider » et du tableau de bord.
 *
 * Une demande se rattache à la régie par l'un de trois indices — chacun manque selon d'où elle vient : `proposedBy`
 * (l'agent qui a eu l'idée), `channel` (posé par la revue du lundi), ou le membre qui la porte. `regieOfRequest` est
 * pure (testée).
 */

export const REGIE_AGENT: Record<string, { key: string; name: string }> = {
  google: { key: "sea-google", name: "Thomas" },
  chatgpt: { key: "sea-chatgpt", name: "Sarah" },
};

export type RawRequest = {
  id: number | string;
  title?: string | null;
  why?: string | null;
  kind?: string | null;
  channel?: string | null;
  proposedBy?: string | null;
  createdAt?: string | null;
  url?: string | null;
  member?: { key?: string | null; name?: string | null } | number | string | null;
};

export type RegieRequest = {
  id: number | string;
  title: string;
  why: string;
  kind: string;
  createdAt: string | null;
  by: string;
};

/** La régie d'une demande, ou null si elle ne concerne ni Google Ads ni ChatGPT Ads. */
export function regieOfRequest(r: RawRequest): "google" | "chatgpt" | null {
  const memberKey = typeof r.member === "object" && r.member ? r.member.key : null;
  for (const regie of ["google", "chatgpt"] as const) {
    const agent = REGIE_AGENT[regie].key;
    if (r.proposedBy === agent || r.channel === regie || memberKey === agent) return regie;
  }
  return null;
}

export async function loadRegieRequests(payload: Payload, regie: "google" | "chatgpt"): Promise<RegieRequest[]> {
  const res = await payload.find({
    collection: "ai-team-requests",
    where: { status: { equals: "ouverte" } },
    sort: "-createdAt",
    pagination: false,
    depth: 1,
    overrideAccess: true,
    select: {
      title: true,
      why: true,
      kind: true,
      channel: true,
      proposedBy: true,
      createdAt: true,
      member: true,
    } as never,
  });
  return (res.docs as unknown as RawRequest[])
    .filter((r) => regieOfRequest(r) === regie)
    .map((r) => ({
      id: r.id,
      title: r.title ?? "Sans titre",
      why: r.why ?? "",
      kind: r.kind ?? "a-faire",
      createdAt: r.createdAt ?? null,
      by: REGIE_AGENT[regie].name,
    }));
}

/** Le nombre de demandes ouvertes par régie, en une lecture. */
export async function countRegieRequests(payload: Payload): Promise<Record<"google" | "chatgpt", number>> {
  const res = await payload.find({
    collection: "ai-team-requests",
    where: { status: { equals: "ouverte" } },
    pagination: false,
    depth: 1,
    overrideAccess: true,
    select: { channel: true, proposedBy: true, member: true } as never,
  });
  const out = { google: 0, chatgpt: 0 };
  for (const r of res.docs as unknown as RawRequest[]) {
    const regie = regieOfRequest(r);
    if (regie) out[regie]++;
  }
  return out;
}
