import type { Payload } from "payload";

import { idOf } from "@/core/lib/relations";
import type { AgentRole } from "@/modules/ads/collections/AdAgents";
import { quotaFullReason, slotsLeft } from "@/modules/ai-team/lib/direction-quota";
import { consignesFor } from "@/modules/ai-team/lib/notebook";
import type { RequestInput } from "@/modules/ai-team/lib/requests";
import type { ChiefKey } from "@/modules/ai-team/lib/veille-domains";
import { memberByKey } from "@/modules/ai-team/lib/shared-data";
import { engineRoleOwner } from "@/modules/ai-team/lib/team";

/**
 * Qui est EN PAUSE dans l'équipe IA — la case « en service » de l'organigramme,
 * lue par le moteur d'agents à ses trois portes d'entrée :
 *  - lancer une préparation (orchestratrice) ;
 *  - planifier un suivi (analyste) ;
 *  - confier une mission à un sous-agent (outil `creer_sous_agent`).
 *
 * Fiable plutôt que décorative : une fiche en pause BLOQUE ces trois gestes.
 * Une table illisible (migration absente, base injoignable) ne bloque rien —
 * le moteur garde son comportement d'avant l'équipe IA, et on le journalise.
 */

export type PausedMember = { name: string; jobTitle: string };

/**
 * Rôle du moteur → la personne en pause qui l'incarne. Un chef en pause met
 * toute son équipe en pause : les rôles de ses sous-agents le sont aussi, au
 * nom du chef (c'est lui qu'il faut remettre en service).
 */
export async function pausedRoles(payload: Payload): Promise<Map<string, PausedMember>> {
  try {
    const res = await payload.find({
      collection: "ai-team-members",
      pagination: false,
      depth: 0,
      overrideAccess: true,
      select: { name: true, jobTitle: true, engineRoles: true, active: true, chief: true } as never,
    });
    type Row = { id: number | string; name: string; jobTitle: string; active?: boolean | null; engineRoles?: string[] | null; chief?: unknown };
    const rows = res.docs as unknown as Row[];
    const byId = new Map(rows.map((m) => [String(m.id), m]));
    const out = new Map<string, PausedMember>();
    for (const m of rows) {
      const chief = byId.get(String(idOf(m.chief)));
      const by = chief && chief.active === false ? chief : m.active === false ? m : null;
      if (!by) continue;
      for (const role of m.engineRoles ?? []) out.set(role, { name: by.name, jobTitle: by.jobTitle });
    }
    return out;
  } catch (err) {
    payload.logger.warn(`[équipe IA] état « en service » illisible, rien n'est bloqué : ${err}`);
    return new Map();
  }
}

/** La phrase qui dit pourquoi un geste est refusé : « Léa (rédactrice) est en pause dans l'équipe IA… » */
export const pausedReason = (m: PausedMember) => `${m.name} (${m.jobTitle.toLowerCase()}) est en pause dans l'équipe IA : la direction peut remettre cet agent en service dans Équipe IA › Organigramme.`;

/** Le membre de l'équipe qui incarne ce rôle du moteur (null si aucun). */
async function memberOfRole(payload: Payload, role: string): Promise<{ id: number | string; name: string; jobTitle: string; chief: number | string | null } | null> {
  const res = await payload.find({ collection: "ai-team-members", where: { engineRoles: { contains: role } }, limit: 1, depth: 0, overrideAccess: true, select: { name: true, jobTitle: true, chief: true } as never });
  const m = res.docs[0] as unknown as { id: number | string; name: string; jobTitle: string; chief?: number | string | { id: number | string } | null } | undefined;
  if (!m) return null;
  const chief = m.chief && typeof m.chief === "object" ? m.chief.id : (m.chief ?? null);
  return { id: m.id, name: m.name, jobTitle: m.jobTitle, chief };
}

/**
 * À qui s'adresse une demande : la direction ne parle qu'aux chefs. Un sous-agent
 * (Camille, cheffe Meta Ads) remonte donc par son chef (Mark) — la demande
 * porte le nom du chef, et dit qui l'a soulevée.
 */
async function speakerOfRole(payload: Payload, role: string): Promise<{ id: number | string; via: string | null } | null> {
  const m = await memberOfRole(payload, role);
  if (!m) return null;
  return m.chief != null ? { id: m.chief, via: `${m.name} (${m.jobTitle})` } : { id: m.id, via: null };
}

/**
 * Le port que le moteur reçoit : qui est en pause, et les demandes à la
 * direction (déposer, relire les réponses), au nom du chef qui incarne le rôle.
 */
export const teamPort = (payload: Payload) => {
  // La feuille de route est lue une fois par port (un réveil, un passage), pas à chaque appel du modèle : la consigne
  // reste aussi identique d'un tour à l'autre, ce qui garde le cache du modèle.
  let roadmap: Promise<string> | null = null;
  return {
  brief: async (): Promise<string> => (await import("@/modules/ai-team/lib/brief")).loadBriefBlock(payload),
  roadmap: (): Promise<string> =>
    (roadmap ??= import("@/modules/ai-team/lib/roadmap").then(async ({ roadmapBlock, roadmapForModel }) => roadmapBlock(await roadmapForModel(payload, "sea")))),
  consignes: async (role: string): Promise<string[]> => {
    const owner = engineRoleOwner(role as AgentRole);
    return owner ? consignesFor(payload, owner.key) : [];
  },
  paused: async (role: string): Promise<string | null> => {
    const m = (await pausedRoles(payload)).get(role);
    return m ? pausedReason(m) : null;
  },
  ask: async (role: string, r: RequestInput, origin: { run: number | string; campaign: number | string }) => {
    const member = await speakerOfRole(payload, role);
    if (!member) throw new Error(`aucun membre de l'équipe n'incarne le rôle « ${role} ».`);
    // La même demande encore ouverte ne se dépose pas deux fois : on rend la première.
    const same = await payload.find({
      collection: "ai-team-requests",
      where: { and: [{ member: { equals: member.id } }, { status: { equals: "ouverte" } }, { title: { equals: r.title } }] },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });
    if (same.docs[0]) return same.docs[0].id as number | string;
    // Le plafond de la semaine (2 tâches par bureau, 12/12/2026) : le moteur publicitaire parle pour le bureau de Mark.
    if ((await slotsLeft(payload, "sea", new Date())) <= 0) return { refus: quotaFullReason("sea") };
    const doc = await payload.create({
      collection: "ai-team-requests",
      data: { member: member.id, kind: r.kind, status: "ouverte", title: r.title, why: member.via ? `Soulevé par ${member.via} : ${r.why}` : r.why, url: r.url, steps: r.steps, question: r.question, run: origin.run, campaign: origin.campaign, origin: "agent" } as never,
      overrideAccess: true,
    });
    return doc.id as number | string;
  },
  answers: async (role: string) => {
    const member = await speakerOfRole(payload, role);
    if (!member) return [];
    const since = new Date(Date.now() - 30 * 86400_000).toISOString();
    const res = await payload.find({
      collection: "ai-team-requests",
      where: { and: [{ member: { equals: member.id } }, { status: { in: ["faite", "repondue"] } }, { closedAt: { greater_than_equal: since } }] },
      sort: "-closedAt",
      limit: 15,
      depth: 0,
      overrideAccess: true,
    });
    return (res.docs as unknown as { title: string; kind: string; status: string; answer?: string | null; closedAt?: string | null }[]).map((d) => ({
      titre: d.title,
      forme: d.kind,
      etat: d.status,
      reponse: d.answer ?? null,
      le: d.closedAt ? d.closedAt.slice(0, 10) : null,
    }));
  },
  };
};

/**
 * Ce que la carte d'un chef impose à toute son équipe, lu en UNE fois par le
 * contrôle de budget avant chaque appel payant :
 *  - `paused` : la case « En service » décochée — toute l'équipe s'arrête ;
 *  - `budgetEur` : le budget IA du mois de l'équipe (celui du SEA pour la
 *    dépense « agents », du SEO/GEO pour « seo », du commercial pour
 *    « commercial ») ; null si rien n'est posé.
 * Fiche illisible : null, rien n'est bloqué.
 */
export async function chiefGate(payload: Payload, chiefKey: ChiefKey): Promise<{ name: string; paused: boolean; budgetEur: number | null } | null> {
  try {
    const m = await memberByKey<{ name?: string; active?: boolean | null; monthlyAiBudgetEur?: number | null }>(payload, chiefKey, {
      name: true,
      active: true,
      monthlyAiBudgetEur: true,
    });
    if (!m) return null;
    return {
      name: String(m.name ?? "Le chef"),
      paused: m.active === false,
      budgetEur: typeof m.monthlyAiBudgetEur === "number" ? m.monthlyAiBudgetEur : null,
    };
  } catch {
    return null;
  }
}

/** Le budget IA du mois d'une équipe, posé sur la carte de son chef (voir chiefGate). */
export async function teamMonthlyBudget(payload: Payload, chiefKey: ChiefKey): Promise<{ name: string; budgetEur: number } | null> {
  const gate = await chiefGate(payload, chiefKey);
  return gate?.budgetEur != null ? { name: gate.name, budgetEur: gate.budgetEur } : null;
}
