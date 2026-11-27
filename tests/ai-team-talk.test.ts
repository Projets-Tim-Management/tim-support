import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/ads/lib/spend", async (orig) => ({
  ...(await orig<typeof import("@/modules/ads/lib/spend")>()),
  assertAdsBudget: vi.fn(async () => {}),
  recordAdsUsage: vi.fn(async () => {}),
}));

import { askAgent } from "@/modules/ai-team/lib/chat";
import { closeRequest, checkRequestStep, KEPT_MARK } from "@/modules/ai-team/lib/requests";
import { buildMyTasks } from "@/modules/ai-team/lib/my-tasks";
import { groupOf } from "@/modules/ai-team/lib/my-tasks-shared";
import { analyzePipeline } from "@/modules/ai-team/lib/pipeline-agent";
import { clientIdOfUrl, nextPlanned, submissionIdOfUrl } from "@/modules/ai-team/lib/planned";
import { applyControl, parseControl } from "@/modules/ai-team/lib/seo-control";
import { factsOf, readSitePages } from "@/modules/ai-team/lib/site-pages";
import { parseTaskOps, vitrineUrls } from "@/modules/ai-team/lib/task-ops";
import { tidyReasons, type TidyFacts, type TidyRequest } from "@/modules/ai-team/lib/tidy";

/**
 * « Parler aux agents » (25/11/2026) : ce que l'équipe a prévu fait taire les agents, le ménage retire ce que la fiche a
 * rendu inutile, un agent change SES tâches quand la direction le lui demande, et un constat SEO se vérifie avant envoi.
 */

const NOW = new Date("2026-11-25T10:00:00Z");

describe("ce qui est déjà prévu sur une fiche", () => {
  it("une tâche ouverte d'aujourd'hui ou à venir compte ; une tâche faite ou en retard, non", () => {
    expect(nextPlanned([{ title: "Appel", dueDate: "2026-12-18T08:00:00Z" }], NOW)).toEqual({ title: "Appel", due: "2026-12-18" });
    expect(nextPlanned([{ title: "Appel", dueDate: "2026-11-25T07:00:00Z" }], NOW)?.due).toBe("2026-11-25");
    expect(nextPlanned([{ title: "Appel", dueDate: "2026-11-24T08:00:00Z" }], NOW)).toBeNull();
    expect(nextPlanned([{ title: "Appel", dueDate: "2026-12-18T08:00:00Z", done: true }], NOW)).toBeNull();
  });
  it("retient la plus proche, même derrière une tâche en retard", () => {
    expect(nextPlanned([{ title: "Vieux", dueDate: "2026-11-01T08:00:00Z" }, { title: "B", dueDate: "2027-01-05T08:00:00Z" }, { title: "A", dueDate: "2026-12-01T08:00:00Z" }], NOW)?.title).toBe("A");
  });
  it("lit la fiche et la demande d'un lien", () => {
    expect(clientIdOfUrl("/admin/collections/partner-clients/33")).toBe("33");
    expect(submissionIdOfUrl("/admin/collections/form-submissions/117")).toBe("117");
    expect(clientIdOfUrl("https://ads.google.com/")).toBeNull();
  });
  it("Nathan ne voit plus rien à relancer sur une affaire qui stagne mais a un appel prévu", () => {
    const deal = { id: "33", name: "Gagneraud", status: "attente-engagement", createdAt: Date.parse("2026-08-25"), amount: 2587, source: null };
    const call = { client: "33", at: Date.parse("2026-11-18"), type: "tache", title: "Appel", done: false, dueAt: Date.parse("2026-12-18T08:00:00Z") };
    expect(analyzePipeline([deal], [], [], [], NOW.getTime()).deals[0].flags.length).toBeGreaterThan(0);
    const d = analyzePipeline([deal], [], [call], [], NOW.getTime()).deals[0];
    expect([d.planned, d.flags]).toEqual([true, []]);
  });
  it("un lead dont l'affaire a avancé n'attend plus de réponse", () => {
    const at = NOW.getTime() - 3 * 86_400_000;
    const leads = analyzePipeline([], [], [], [{ id: "1", at, client: "5", name: "A", status: "demo-programmee" }, { id: "2", at, client: "6", name: "B", status: "nouvelle" }], NOW.getTime()).leads;
    expect(leads.map((l) => l.answered)).toEqual([true, false]);
  });
});

describe("le ménage des tâches commerciales", () => {
  const facts: TidyFacts = {
    planned: new Map([["33", { title: "Appel", due: "2026-12-18" }]]),
    status: new Map([["33", "attente-engagement"], ["239", "perdue"], ["16", "actif"], ["32", "en-test"], ["7", "nouvelle"]]),
    submissions: new Map([["113", { client: null, local: true, created: true }], ["112", { client: "16", local: false, created: true }], ["106", { client: null, local: false, created: true }]]),
  };
  const req = (id: string, url: string, title = "Appeler", over: Partial<TidyRequest> = {}): TidyRequest => ({ id, key: "chef-com", title, url, createdAt: `2026-11-${id.padStart(2, "0")}`, answer: null, ...over });
  const fiche = (n: number) => `/admin/collections/partner-clients/${n}`;
  const sub = (n: number) => `/admin/collections/form-submissions/${n}`;
  const LEAD = "🔴 Urgent — Répondre à X : demande sans réponse";

  it("retire ce qui est prévu, perdu, traité, ou n'était pas un lead", () => {
    const r = tidyReasons([req("1", fiche(33)), req("2", fiche(239)), req("3", sub(113), LEAD), req("4", sub(112), LEAD), req("5", sub(106), LEAD), req("6", fiche(999))], facts);
    expect(r.get("1")).toMatch(/déjà prévu « Appel » le 18 décembre/);
    expect(r.get("2")).toMatch(/perdue/);
    expect(r.get("3")).toMatch(/essai/);
    expect(r.get("4")).toMatch(/client en place/);
    expect(r.get("5")).toMatch(/supprimée/);
    expect(r.get("6")).toMatch(/n'existe plus/);
  });
  it("garde un vrai lead, une tâche sur un client en place, et ce qui n'est pas commercial", () => {
    const r = tidyReasons([req("1", fiche(7), LEAD), req("2", fiche(16)), req("3", fiche(33), "x", { key: "chef-seo" })], facts);
    expect(r.size).toBe(0);
  });
  it("deux tâches sur la même fiche : la plus récente reste", () => {
    expect([...tidyReasons([req("1", fiche(32)), req("2", fiche(32), "🔴 Urgent — Décider")], facts).keys()]).toEqual(["1"]);
  });
  it("ne retouche pas une tâche que la direction a remise", () => {
    expect(tidyReasons([req("1", fiche(33), "Appeler", { answer: KEPT_MARK })], facts).size).toBe(0);
    expect(closeRequest({ kind: "a-faire", status: "retiree" }, "rouvrir", "")).toEqual({ ok: true, status: "ouverte", answer: KEPT_MARK });
  });
});

describe("les gestes d'un agent sur ses tâches", () => {
  const ctx = { ids: new Set(["r15", "o10"]), keys: new Set(["seo-contenu"]) };
  const block = (o: unknown, r?: unknown) => `C'est noté.<taches>${JSON.stringify(o)}</taches>${r ? `<regles>${JSON.stringify(r)}</regles>` : ""}`;

  it("lit retraits, corrections, ajouts et règles, et les sort du texte", () => {
    const p = parseTaskOps(
      block(
        { retirer: [{ id: "r15", raison: "déjà prévu" }], modifier: [{ id: "o10", raison: "constat faux", titre: "Nouveau", echeance: "2026-12-01" }], ajouter: [{ titre: "Q", pourquoi: "P", question: "Oui ou non ?" }] },
        [{ texte: "Lire avant d'affirmer.", pour: "equipe" }, { texte: "x", pour: "inconnu" }],
      ),
      ctx,
    );
    expect(p.text).toBe("C'est noté.");
    expect(p.broken).toBe(false);
    expect(p.ops.drop).toEqual([{ id: "r15", reason: "déjà prévu" }]);
    expect(p.ops.edit).toEqual([{ id: "o10", reason: "constat faux", title: "Nouveau", due: "2026-12-01" }]);
    expect(p.ops.add[0]).toMatchObject({ question: "Oui ou non ?", steps: [] });
    expect(p.ops.rules).toEqual([{ text: "Lire avant d'affirmer.", target: "equipe" }]);
  });
  it("ignore une tâche qui n'est pas à lui, un geste sans raison, un doublon, un ajout vide", () => {
    const { ops } = parseTaskOps(block({ retirer: [{ id: "r99", raison: "x" }, { id: "r15" }], modifier: [{ id: "o10", raison: "rien" }], ajouter: [{ titre: "T", pourquoi: "P" }] }), ctx);
    expect(ops).toEqual({ drop: [], edit: [], add: [], rules: [] });
  });
  it("dit quand un bloc est illisible ou coupé", () => {
    expect(parseTaskOps("Voilà.<taches>{pas du json</taches>", ctx).broken).toBe(true);
    const cut = parseTaskOps('Voilà.<taches>{"retirer":[', ctx);
    expect([cut.broken, cut.text]).toEqual([true, "Voilà."]);
    expect(parseTaskOps("Une simple réponse.", ctx)).toMatchObject({ broken: false, text: "Une simple réponse." });
  });
  it("un lien hors des pages connues est retiré", () => {
    expect(parseTaskOps(block({ ajouter: [{ titre: "T", pourquoi: "P", lien: "https://ailleurs.example", etapes: ["a"] }] }), ctx).ops.add[0].url).toBeNull();
  });
  it("une étape cochée garde son prompt", () => {
    const r = checkRequestStep({ kind: "a-faire", status: "ouverte", steps: [{ text: "Coller", minutes: 5, prompt: "Le prompt" }, "Autre"] }, 0, true);
    expect(r).toMatchObject({ ok: true, steps: [{ text: "Coller", done: true, minutes: 5, prompt: "Le prompt" }, { text: "Autre", done: false }] });
  });
  it("une tâche retirée se range à part, avec sa raison", () => {
    const [t] = buildMyTasks({ requests: [{ id: 15, member: 1, kind: "a-faire", status: "retiree", title: "Appeler", why: "x", answer: "Retirée par Jordan : déjà prévu", createdAt: "2026-11-16", closedAt: "2026-11-25" }], objectives: [], actions: [], members: [{ id: 1, key: "chef-com", name: "Jordan" }], goals: [], campaigns: [], pendingCreatives: [], proposedActions: [] });
    expect([t.status, t.retiredWhy, groupOf(t, "2026-11-25")]).toEqual(["retire", "Retirée par Jordan : déjà prévu", "retirees"]);
  });
});

describe("parler à un agent, de bout en bout", () => {
  const JORDAN = { id: 1, key: "com-essais", name: "Jade", jobTitle: "Responsable des essais", level: "sous-agent", chief: 9, active: true };
  const CHIEF = { id: 9, key: "chef-com", name: "Jordan", jobTitle: "Directeur commercial", level: "chef" };
  const writes: { op: string; collection: string; id?: unknown; data: Record<string, unknown> }[] = [];
  const payload = {
    logger: { warn: vi.fn() },
    find: vi.fn(async ({ collection, where }: { collection: string; where?: { key?: { equals?: string }; chief?: unknown } }) => {
      if (collection === "ai-team-members" && where?.key) return { docs: [where.key.equals === "chef-com" ? CHIEF : JORDAN] };
      if (collection === "ai-team-members") return { docs: [{ id: 1, key: "com-essais", name: "Jade", jobTitle: "x" }] };
      if (collection === "ai-team-requests") return { docs: [{ id: 45, member: JORDAN, kind: "a-faire", status: "ouverte", title: "Appeler Aralia", why: "x", steps: ["a"], createdAt: "2026-11-24" }, { id: 47, member: CHIEF, kind: "a-faire", status: "ouverte", title: "Pas à elle", why: "Idée de Malo", steps: [], createdAt: "2026-11-24" }] };
      return { docs: [] };
    }),
    findGlobal: vi.fn(async () => ({})),
    count: vi.fn(async () => ({ totalDocs: 0 })),
    create: vi.fn(async ({ collection, data }: { collection: string; data: Record<string, unknown> }) => (writes.push({ op: "create", collection, data }), { id: writes.length })),
    update: vi.fn(async ({ collection, id, data }: { collection: string; id: unknown; data: Record<string, unknown> }) => (writes.push({ op: "update", collection, id, data }), {})),
  };
  beforeEach(() => void (writes.length = 0));

  it("un sous-agent retire sa tâche, pas celle d'un autre, et retient la règle", async () => {
    const model = vi.fn(async () => ({ content: [{ type: "text", text: 'D\'accord.<taches>{"retirer":[{"id":"r45","raison":"fait"},{"id":"r47","raison":"fait"}]}</taches><regles>[{"texte":"Ne pas insister.","pour":"equipe"}]</regles>' }] as never, stopReason: "end_turn", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 } }));
    const r = await askAgent(payload as never, { memberKey: "com-essais", text: "Retire Aralia.", userId: 3 }, { model, now: NOW });
    expect(r.answer).toBe("D'accord.");
    expect(writes.filter((w) => w.collection === "ai-team-requests").map((w) => [w.id, w.data.status, w.data.answer])).toEqual([["45", "retiree", "Retirée par Jade : fait"]]);
    expect(writes.find((w) => w.collection === "ai-team-notes")?.data).toMatchObject({ member: 9, target: 1, kind: "consigne", reason: "Demandé par la direction" });
    expect(r.noted).toEqual(["🗑️ Retirée : « Appeler Aralia » — fait", "📌 Consigne retenue pour Jade : Ne pas insister."]);
  });
});

describe("lire une page avant d'en parler", () => {
  const html = '<html><head><title>Contact</title><meta name="robots" content="index"><link rel="canonical" href="https://tim-management.co/contact"></head><body><h1>Nous contacter</h1><script>"<a href=/faux>x</a>"</script><a href="/contact-visio">Rendez-vous en visio</a><a href="/contact?utm_source=blog">Démo</a><button>Envoyer</button></body></html>';
  it("rend liens, boutons, titres, et repère un utm interne", () => {
    const f = factsOf("https://tim-management.co/contact", 200, html);
    expect(f).toMatchObject({ title: "Contact", robots: "index", canonical: "https://tim-management.co/contact", headings: ["h1 Nous contacter"], buttons: ["Envoyer"], utmInternes: ["/contact?utm_source=blog"] });
    expect(f.links.map((l) => l.vers)).toEqual(["/contact-visio", "/contact?utm_source=blog"]);
  });
  it("dit quelles pages mènent à la page visée, et s'arrête au premier 503", async () => {
    const seen: string[] = [];
    const ok = await readSitePages(["https://tim-management.co/contact-visio"], { waitMs: 0, fetcher: async (u) => (seen.push(u), { status: 200, html }) });
    expect(ok.liensVersLesPagesVisees["/contact-visio"]).toEqual(["/", "/contact", "/offres"]);
    const down = await readSitePages(["https://tim-management.co/a"], { waitMs: 0, fetcher: async () => ({ status: 503, html: "" }) });
    expect([down.pages.length, down.nonLues.length]).toEqual([0, 4]);
  });
  it("trouve les adresses du site dans un texte", () => {
    expect(vitrineUrls(["Voir https://tim-management.co/contact-visio ; https://tim-management.co/offres?x=1, et https://tool-advisor.fr/"])).toEqual(["https://tim-management.co/contact-visio", "https://tim-management.co/offres"]);
  });
});

describe("le contrôle des objectifs avant envoi", () => {
  const obj = (rank: number, title: string) => ({ rank, title, page: "", diagnosis: "ancien", benchmark: "", why: "w", measure: "", evidence: "correle" as const, proposedBy: null, goal: null, dueDay: 0, steps: [], minutes: 10 });
  it("garde, corrige, change en question ou retire", () => {
    const c = parseControl('<controle>[{"rang":1,"verdict":"retirer","raison":"le lien existe"},{"rang":2,"verdict":"corriger","raison":"r","constat":"juste"},{"rang":3,"verdict":"question","question":"Oui ?"},{"rang":9,"verdict":"garder"},{"rang":4,"verdict":"question"}]</controle>', new Set([1, 2, 3, 4]))!;
    const r = applyControl([obj(1, "A"), obj(2, "B"), obj(3, "C"), obj(4, "D")], c);
    expect(r.kept.map((o) => [o.rank, o.title, o.diagnosis])).toEqual([[1, "B", "juste"], [2, "D", "ancien"]]);
    expect(r.questions[0].question).toBe("Oui ?");
    expect(r.dropped).toEqual([{ title: "A", reason: "le lien existe" }]);
    expect(parseControl("rien", new Set([1]))).toBeNull();
  });
});
