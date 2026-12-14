import type { Payload } from "payload";

import { idOf } from "@/core/lib/relations";
import { unbook, type BookedSlot } from "@/modules/ai-team/lib/agenda";
import { DAY_MS } from "@/modules/ai-team/lib/format";
import { DIRECTION_MARK } from "@/modules/ai-team/lib/notebook";
import { clientIdOfUrl, plannedTasks } from "@/modules/ai-team/lib/planned";
import { handOffToCrm } from "@/modules/ai-team/lib/crm-handoff";
import { quotaFullReason, slotsLeft } from "@/modules/ai-team/lib/direction-quota";
import { safeRequestUrl } from "@/modules/ai-team/lib/requests";
import { stepsOf } from "@/modules/ai-team/lib/roadmap";
import { OFFICES, teamOfKey, type TeamKey } from "@/modules/ai-team/lib/veille-domains";

/**
 * CE QU'UN AGENT CHANGE À SES TÂCHES QUAND LA DIRECTION LUI PARLE (25/11/2026 : « un endroit où je peux leur parler,
 * qu'ils viennent tous lire et modifier leurs tâches : les supprimer, en ajouter, les modifier »).
 *
 * L'agent termine sa réponse par un bloc <taches> ; le code vérifie chaque geste (une tâche OUVERTE et À LUI, une
 * raison, des textes bornés) avant de l'écrire. Un chef touche aux tâches de son bureau ; un sous-agent, aux siennes.
 * Rien n'est effacé : une tâche retirée va dans « Mes tâches › Retirées », d'où la direction peut la remettre.
 * L'agent peut aussi noter les consignes de la direction (<regles>) : elles sont jointes à chacun de ses travaux
 * suivants, et il ne peut pas les modifier de lui-même.
 */

type Raw = Record<string, unknown>;
export type AgentRef = { id: string; key: string; name: string; chief: boolean };
export type OpenTask = { id: string; title: string; why: string; steps: { text: string; minutes: number | null; prompt: string | null; done: boolean }[]; due: string | null; question: boolean; url: string | null; from: string; doc: Raw };
export type StepInput = { text: string; minutes: number | null; prompt: string | null };
export type TaskOps = {
  drop: { id: string; reason: string }[];
  edit: { id: string; reason: string; title?: string; why?: string; due?: string; steps?: StepInput[] }[];
  add: { title: string; why: string; question: string | null; url: string | null; steps: StepInput[] }[];
  rules: { text: string; target: string }[];
};

const MAX_ADD = 5;
const MAX_RULES = 15;
const MAX_STEPS = 8;
const EMPTY: TaskOps = { drop: [], edit: [], add: [], rules: [] };

export const TASKS_FORMAT = [
  "TES TÂCHES CHEZ LA DIRECTION (mesTachesChezLaDirection) : d'ici, tu peux les changer, et c'est ce qu'elle attend de toi.",
  "- Ce que la direction te dit sur tes tâches ou sur ta façon de travailler est une CONSIGNE, pas une idée à débattre : tu l'appliques tout de suite, dans cette réponse. Si tu n'es pas d'accord, dis-le en une phrase, après l'avoir appliquée.",
  "- Quand elle te demande de revoir tes tâches, te signale une erreur ou te transmet un compte rendu : relis TOUTES tes tâches ouvertes une par une à cette lumière, pas seulement celles qu'elle cite. Retire celles qui ne tiennent plus, corrige celles qui ont un fond juste, n'en ajoute que si elle le demande ou si la correction l'exige. Dans le doute sur un fait, remplace la tâche par une question fermée.",
  "- Reconnais ce qui est faux sans te justifier, en une ou deux phrases. Ne dis jamais « c'est retiré » ou « c'est modifié » sans le geste correspondant dans le bloc : sans lui, rien ne change.",
  "- Une simple question de sa part ne change aucune tâche : réponds, sans bloc.",
  "- PLAFOND : ton bureau ne donne que 2 tâches par semaine à la direction (12/12/2026) ; le code refuse les suivantes. Une tâche que tu retires dans le même bloc libère sa place pour celle qui la remplace. Une action sur un client ou un prospect précis (bureau commercial) va sur sa fiche du CRM : donne le lien de la fiche.",
  "Pour agir, termine ta réponse par ce bloc (rubriques sans objet omises) :",
  '<taches>{"retirer":[{"id":"r15","raison":"…"}],"modifier":[{"id":"o10","raison":"ce qui change et pourquoi","titre":"…","pourquoi":"…","echeance":"AAAA-MM-JJ","etapes":[{"texte":"…","minutes":15,"prompt":"…"}]}],"ajouter":[{"titre":"…","pourquoi":"…","etapes":[{"texte":"…","minutes":15,"prompt":"…"}],"lien":"/admin/… ou vide"},{"titre":"…","pourquoi":"…","question":"une question fermée à la direction"}]}</taches>',
  "« modifier » : seulement les champs qui changent ; les étapes, elles, se donnent toutes.",
  'Et ce que tu dois retenir POUR TOUJOURS de ce qu\'elle vient de dire (une règle de travail, pas un fait de passage), une règle par phrase claire et complète, sans en oublier ni les adoucir : <regles>[{"texte":"…","pour":"equipe, ou la clé du membre concerné"}]</regles>. N\'y remets pas une règle déjà dans consignesDeLaDirection.',
].join("\n");

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const stepsIn = (v: unknown): StepInput[] =>
  (Array.isArray(v) ? v : [])
    .map((x) => {
      const o = (x && typeof x === "object" ? x : { texte: x }) as Raw;
      const m = Number(o.minutes);
      return { text: str(o.texte, 600), minutes: Number.isFinite(m) && m > 0 ? Math.min(240, Math.round(m)) : null, prompt: str(o.prompt, 6_000) || null };
    })
    .filter((s) => s.text)
    .slice(0, MAX_STEPS);
const json = (text: string, tag: string): unknown => {
  const m = text.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i"));
  if (!m) return null;
  try {
    return JSON.parse(m[1].trim().replace(/^```(?:json)?|```$/g, ""));
  } catch {
    return undefined;
  }
};

/**
 * Sépare la réponse de ses blocs, et vérifie chaque geste : une tâche connue (`ids`), une raison ; une règle adressée
 * au bureau ou à un membre (`keys`). `broken` : un bloc était là mais illisible (la direction doit le savoir). Pure.
 */
export function parseTaskOps(text: string, ctx: { ids: Set<string>; keys: Set<string> }): { text: string; ops: TaskOps; broken: boolean } {
  const clean = text.replace(/<(taches|regles)>[\s\S]*?(<\/\1>|$)/gi, "").trim();
  const t = json(text, "taches");
  const r = json(text, "regles");
  const cut = /<(taches|regles)>(?![\s\S]*<\/\1>)/i.test(text);
  const broken = t === undefined || r === undefined || cut;
  const o = (t && typeof t === "object" ? t : {}) as Raw;
  const list = (v: unknown) => (Array.isArray(v) ? (v as Raw[]).filter((x) => x && typeof x === "object") : []);
  const seen = new Set<string>();
  const known = (x: Raw) => {
    const id = str(x.id, 20);
    if (!ctx.ids.has(id) || seen.has(id) || !str(x.raison, 600)) return null;
    seen.add(id);
    return id;
  };
  const drop = list(o.retirer).flatMap((x) => {
    const id = known(x);
    return id ? [{ id, reason: str(x.raison, 600) }] : [];
  });
  const edit = list(o.modifier).flatMap((x) => {
    const id = known(x);
    if (!id) return [];
    const due = str(x.echeance, 10);
    const steps = stepsIn(x.etapes);
    const e = { id, reason: str(x.raison, 600), ...(str(x.titre, 160) ? { title: str(x.titre, 160) } : {}), ...(str(x.pourquoi, 2_000) ? { why: str(x.pourquoi, 2_000) } : {}), ...(/^\d{4}-\d{2}-\d{2}$/.test(due) && Number.isFinite(Date.parse(due)) ? { due } : {}), ...(steps.length ? { steps } : {}) };
    return Object.keys(e).length > 2 ? [e] : [];
  });
  const add = list(o.ajouter)
    .flatMap((x) => {
      const title = str(x.titre, 160);
      const why = str(x.pourquoi, 2_000);
      const question = str(x.question, 1_000) || null;
      const steps = stepsIn(x.etapes);
      return title && why && (question || steps.length) ? [{ title, why, question, url: question ? null : safeRequestUrl(x.lien), steps: question ? [] : steps }] : [];
    })
    .slice(0, MAX_ADD);
  const rules = list(r)
    .flatMap((x) => {
      const target = str(x.pour, 60) || "equipe";
      return str(x.texte, 800) && (target === "equipe" || ctx.keys.has(target)) ? [{ text: str(x.texte, 800), target }] : [];
    })
    .slice(0, MAX_RULES);
  return { text: clean, ops: broken && !t && !r ? EMPTY : { drop, edit, add, rules }, broken };
}

/** Les tâches ouvertes qu'un agent peut changer : celles de son bureau (chef), ou les siennes (sous-agent). */
export async function loadAgentTasks(payload: Payload, me: AgentRef): Promise<OpenTask[]> {
  const team = teamOfKey(me.key);
  const common = { pagination: false, overrideAccess: true } as const;
  const [requests, objectives] = await Promise.all([
    payload.find({ collection: "ai-team-requests", where: { status: { equals: "ouverte" } }, sort: "-createdAt", depth: 1, ...common }).then((r) => r.docs as unknown as Raw[]),
    team === "seo" ? payload.find({ collection: "ai-team-objectives", where: { status: { equals: "a-faire" } }, sort: "rank", depth: 1, ...common }).then((r) => r.docs as unknown as Raw[]) : [],
  ]);
  const memberKey = (d: Raw) => String((d.member as Raw | null)?.key ?? "");
  const mine = (d: Raw) => me.chief || memberKey(d) === me.key || d.proposedBy === me.key || String(d.why ?? "").includes(`Idée de ${me.name}`);
  return [
    ...requests
      .filter((d) => teamOfKey(memberKey(d)) === team && memberKey(d) && mine(d))
      .map((d) => ({ id: `r${d.id}`, title: String(d.title ?? ""), why: String(d.why ?? ""), steps: stepsOf(d.steps), due: null, question: d.kind === "question", url: (d.url as string | null) ?? null, from: String((d.member as Raw).name ?? ""), doc: d })),
    ...objectives
      .filter(mine)
      .map((d) => ({ id: `o${d.id}`, title: String(d.title ?? ""), why: String(d.why ?? ""), steps: stepsOf(d.steps), due: d.dueDate ? String(d.dueDate).slice(0, 10) : null, question: false, url: null, from: String(d.proposedBy ?? me.key), doc: d })),
  ];
}

/** Les tâches telles que l'agent les relit, avec ce qui est déjà prévu sur la fiche visée. */
export async function tasksForModel(payload: Payload, tasks: OpenTask[], now: Date) {
  const planned = await plannedTasks(payload, tasks.flatMap((t) => clientIdOfUrl(t.url) ?? []), now).catch(() => new Map());
  return tasks.map((t) => {
    const p = planned.get(clientIdOfUrl(t.url) ?? "");
    return {
      id: t.id,
      titre: t.title,
      confieePar: t.from,
      depuis: String(t.doc.createdAt ?? "").slice(0, 10),
      ...(t.due ? { echeance: t.due } : {}),
      ...(t.question ? { question: t.doc.question } : {}),
      ...(t.url ? { lien: t.url } : {}),
      ...(t.doc.page ? { page: t.doc.page } : {}),
      ...(t.doc.diagnosis ? { constat: String(t.doc.diagnosis).slice(0, 1_500) } : {}),
      pourquoi: t.why.slice(0, 1_000),
      etapes: t.steps.map((s) => ({ texte: s.text.slice(0, 500), ...(s.minutes ? { minutes: s.minutes } : {}), ...(s.prompt ? { prompt: s.prompt.slice(0, 2_500) } : {}), faite: s.done })),
      ...(p ? { dejaPrevuSurLaFiche: p } : {}),
    };
  });
}

/** Les adresses du site vitrine citées dans ces tâches (pour relire les pages avant de conclure). Pure. */
export function vitrineUrls(texts: string[]): string[] {
  const out = new Set<string>();
  for (const t of texts) for (const m of t.matchAll(/https:\/\/(?:www\.)?tim-management\.co(\/[^\s"'<>)\],;»]*)?/g)) out.add(`https://tim-management.co${(m[1] ?? "").replace(/[.:]+$/, "").replace(/[?#].*$/, "")}`);
  return [...out];
}

const quoted = (s: string) => `« ${s.replace(/^🔴 Urgent — /, "")} »`;

/** Écrit les gestes vérifiés, et rend une ligne par geste (affichée sous la réponse). Un geste qui échoue n'empêche pas les autres. */
export async function applyTaskOps(payload: Payload, o: { me: AgentRef; ops: TaskOps; tasks: OpenTask[]; crew: { id: string; key: string; name: string }[]; chiefId: string; sourceMessage?: number | string | null; now: Date }): Promise<string[]> {
  const byId = new Map(o.tasks.map((t) => [t.id, t]));
  const at = o.now.toISOString();
  const lines: string[] = [];
  const safe = async (line: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      lines.push(line);
    } catch (e) {
      lines.push(`⚠️ Pas enregistré : ${line}`);
      payload.logger.warn(`[équipe IA] tâches de ${o.me.name} : ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  for (const d of o.ops.drop) {
    const t = byId.get(d.id)!;
    const why = `Retirée par ${o.me.name} : ${d.reason}`;
    await safe(`🗑️ Retirée : ${quoted(t.title)} — ${d.reason}`, async () => {
      if (t.id.startsWith("r")) return payload.update({ collection: "ai-team-requests", id: String(t.doc.id), data: { status: "retiree", closedAt: at, answer: why.slice(0, 2_000) } as never, overrideAccess: true });
      // La raison se garde dans « verdict » (sans résultat) : c'est ce que « Retirées » affiche.
      await payload.update({ collection: "ai-team-objectives", id: String(t.doc.id), data: { status: "abandonne", closedAt: at, verdict: why.slice(0, 2_000) } as never, overrideAccess: true });
      const member = t.doc.member as Raw | null;
      // Seuls les créneaux À VENIR quittent l'agenda : le temps déjà passé y reste.
      const slots = (Array.isArray(t.doc.slots) ? t.doc.slots : []) as BookedSlot[];
      await unbook(payload, member?.calendarConnection ?? null, slots.filter((s) => Date.parse(s.end) > o.now.getTime()));
    });
  }
  for (const e of o.ops.edit) {
    const t = byId.get(e.id)!;
    // Une étape inchangée garde sa coche.
    const done = new Set(t.steps.filter((s) => s.done).map((s) => s.text));
    const steps = e.steps?.map((s) => ({ ...s, done: done.has(s.text) }));
    const isRequest = t.id.startsWith("r");
    const fields = [e.title ? "titre" : "", e.why ? "pourquoi" : "", e.due && !isRequest ? "échéance" : "", steps && !t.question ? "étapes" : ""].filter(Boolean);
    if (!fields.length) continue;
    const data = isRequest
      ? { ...(e.title ? { title: e.title } : {}), ...(e.why ? { why: e.why } : {}), ...(steps && !t.question ? { steps } : {}) }
      : { ...(e.title ? { title: e.title } : {}), ...(e.why ? { why: e.why } : {}), ...(e.due ? { dueDate: `${e.due}T17:00:00.000Z` } : {}), ...(steps ? { steps, minutes: steps.reduce((n, s) => n + (s.minutes ?? 0), 0) || null } : {}) };
    await safe(`✏️ Modifiée (${fields.join(", ")}) : ${quoted(e.title ?? t.title)} — ${e.reason}`, () => payload.update({ collection: isRequest ? "ai-team-requests" : "ai-team-objectives", id: String(t.doc.id), data: data as never, overrideAccess: true }));
  }
  const titles = new Set(o.tasks.map((t) => t.title.toLowerCase()));
  // Une fiche qui a une tâche à venir n'est pas ajoutée, même demandée par mégarde.
  const planned = await plannedTasks(payload, o.ops.add.flatMap((a) => clientIdOfUrl(a.url) ?? []), o.now).catch(() => new Map());
  // Le plafond de la semaine (2 tâches par bureau, 12/12/2026). Une tâche retirée dans le même geste libère sa place
  // pour celle qui la remplace (une correction) ; le commercial au cas par cas va sur la fiche du CRM, hors plafond.
  const office = teamOfKey(o.me.key);
  let room = o.ops.add.length ? (await slotsLeft(payload, office, o.now)) + o.ops.drop.length : 0;
  for (const a of o.ops.add) {
    if (titles.has(a.title.toLowerCase()) || planned.has(clientIdOfUrl(a.url) ?? "")) continue;
    titles.add(a.title.toLowerCase());
    if (office === "com" && clientIdOfUrl(a.url)) {
      await safe(`📇 Posée sur la fiche du CRM : ${quoted(a.title)}`, async () => {
        const r = await handOffToCrm(payload, { url: a.url!, title: a.title, why: a.why, steps: a.steps.map((x) => x.text), from: o.me.name }, o.now);
        if (r === "deja-prevue") throw new Error("la fiche a déjà une tâche ouverte");
      });
      continue;
    }
    if (room <= 0) {
      lines.push(`⛔ Pas ajoutée : ${quoted(a.title)} — ${quotaFullReason(office)}`);
      continue;
    }
    room -= 1;
    await safe(`➕ Ajoutée : ${quoted(a.title)}`, () =>
      payload.create({
        collection: "ai-team-requests",
        data: { member: Number(o.me.id), kind: a.question ? "question" : "a-faire", status: "ouverte", title: a.title, why: a.why, question: a.question, url: a.url, steps: a.steps, origin: "agent", channel: teamOfKey(o.me.key) === "seo" ? "seo" : "tous", proposedBy: o.me.chief ? null : o.me.key } as never,
        overrideAccess: true,
      }),
    );
  }
  const byKey = new Map(o.crew.map((m) => [m.key, m]));
  for (const r of o.ops.rules) {
    // Pour tout le bureau : adressée au chef, et lue par toute son équipe (consignesFor).
    const target = r.target === "equipe" ? (o.me.chief ? { id: o.chiefId, name: "toute l'équipe" } : { id: o.me.id, name: o.me.name }) : byKey.get(r.target);
    if (!target) continue;
    await safe(`📌 Consigne retenue pour ${target.name} : ${r.text}`, () =>
      payload.create({
        collection: "ai-team-notes",
        data: { member: Number(o.chiefId), kind: "consigne", text: r.text, reason: DIRECTION_MARK, target: Number(target.id), status: "active", origin: "conversation", sourceMessage: o.sourceMessage ?? null, history: [{ at, change: "📌 Demandée par la direction", reason: null }] } as never,
        overrideAccess: true,
      }),
    );
  }
  return lines;
}

export type DirectionRule = { id: string; office: TeamKey; text: string; to: string; since: string };

/** Les consignes de la direction en cours, tous bureaux : l'écran les montre et permet de les retirer. */
export async function loadDirectionRules(payload: Payload): Promise<DirectionRule[]> {
  const res = await payload.find({ collection: "ai-team-notes", where: { and: [{ kind: { equals: "consigne" } }, { status: { equals: "active" } }, { reason: { equals: DIRECTION_MARK } }] }, sort: "createdAt", pagination: false, depth: 1, overrideAccess: true }).catch(() => null);
  return ((res?.docs ?? []) as unknown as Raw[]).flatMap((d) => {
    const chief = d.member as Raw | null;
    const target = d.target as Raw | null;
    if (!chief || typeof chief !== "object" || !target || typeof target !== "object") return [];
    return [{ id: String(d.id), office: teamOfKey(String(chief.key)), text: String(d.text ?? ""), to: String(idOf(target)) === String(idOf(chief)) ? "Toute l'équipe" : String(target.name), since: String(d.createdAt ?? "").slice(0, 10) }];
  });
}

/** Ce que montre « Retirées » dans « Mes tâches » : 14 jours. */
export const RETIRED_DAYS_MS = 14 * DAY_MS;
export const chiefKeyOf = (key: string) => OFFICES[teamOfKey(key)].chief;
