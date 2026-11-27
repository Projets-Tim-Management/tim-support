import type { AdminViewServerProps } from "payload";

import { DefaultTemplate } from "@payloadcms/next/templates";
import { Gutter } from "@payloadcms/ui";

import { isDirection } from "@/core/access";
import { AgentsPanel, type Agent } from "@/modules/ai-team/admin/AgentsPanel";
import type { ChatMessage } from "@/modules/ai-team/admin/ChatBox";
import { MyTasksBoard } from "@/modules/ai-team/admin/MyTasksBoard";
import { loadChat } from "@/modules/ai-team/lib/chat-history";
import { loadMyTasks } from "@/modules/ai-team/lib/my-tasks";
import { loadDirectionRules } from "@/modules/ai-team/lib/task-ops";
import { runTidy } from "@/modules/ai-team/lib/tidy";
import { teamOfKey } from "@/modules/ai-team/lib/veille-domains";

/**
 * Écran « Mes tâches » (/admin/mes-taches, 16/11/2026) — réservé à la direction : tout ce qu'elle a à faire, au
 * même endroit, une couleur par bureau ; le détail, les étapes à cocher, la réponse aux questions et la conversation
 * avec le chef qui l'a confiée. Voir lib/my-tasks.
 */
export default async function MyTasksPage({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req } = initPageResult;
  const allowed = isDirection(req.user);
  const sp = await searchParams;
  const focus = typeof sp?.tache === "string" ? sp.tache : null;
  // Le ménage d'abord : la direction ne voit pas une tâche que la fiche a rendue inutile depuis le dernier réveil.
  if (allowed) await runTidy(req.payload).catch((e) => req.payload.logger.warn(`[équipe IA] ménage des tâches : ${e instanceof Error ? e.message : String(e)}`));
  const [data, members, rules] = allowed
    ? await Promise.all([
        loadMyTasks(req.payload),
        req.payload
          .find({ collection: "ai-team-members", sort: "order", pagination: false, depth: 0, overrideAccess: true, select: { key: true, name: true, portrait: true, active: true, jobTitle: true, level: true } as never })
          .then((r) => r.docs as unknown as { id: number; key: string; name: string; portrait: string; active?: boolean | null; jobTitle?: string | null; level?: string | null }[]),
        loadDirectionRules(req.payload),
      ])
    : [null, [], []];
  // Les agents en service seulement : on ne parle pas à un agent en pause.
  const inService = members.filter((c) => c.active !== false);
  const live = inService.filter((c) => c.level === "chef");
  // Chaque chef avant son équipe.
  const agents: Agent[] = inService.map((m) => ({ key: m.key, name: m.name, jobTitle: String(m.jobTitle ?? ""), portrait: m.portrait, office: teamOfKey(m.key), chief: m.level === "chef" })).sort((a, b) => Number(b.chief) - Number(a.chief));
  const people = Object.fromEntries(live.map((c) => [c.key, { name: c.name, portrait: c.portrait }]));
  const chats: Record<string, ChatMessage[]> = Object.fromEntries(await Promise.all(inService.map(async (c) => [c.key, await loadChat(req.payload, c.id)] as const)));
  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={initPageResult.locale}
      params={params}
      payload={req.payload}
      permissions={initPageResult.permissions}
      searchParams={searchParams}
      user={req.user ?? undefined}
      visibleEntities={initPageResult.visibleEntities}
    >
      <Gutter>
        <div className="ait">
          <header className="ait-head">
            <h1 className="ait-title">Mes tâches</h1>
            <p className="ait-sub">Tout ce que vous avez à faire, au même endroit. Ouvrez une tâche pour son détail, cochez au fur et à mesure.</p>
          </header>
          {data && <AgentsPanel agents={agents} rules={rules} chats={chats} />}
          {data ? <MyTasksBoard tasks={data.tasks} today={data.today} people={people} chats={chats} focus={focus} /> : <p className="ait-empty">Cet écran est réservé à la direction.</p>}
        </div>
      </Gutter>
    </DefaultTemplate>
  );
}
