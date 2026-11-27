"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import type { ChatMessage } from "@/modules/ai-team/admin/ChatBox";
import { postJson } from "@/modules/ai-team/admin/roadmap-ui";
import { Portrait } from "@/modules/ai-team/lib/portraits";
import type { DirectionRule } from "@/modules/ai-team/lib/task-ops";

/**
 * « PARLER AUX AGENTS » (25/11/2026), en tête de « Mes tâches » : un message à toute l'équipe, à un bureau ou à un seul
 * agent — tapé, collé ou joint en fichier texte. Chacun relit ses tâches ouvertes, les change, et dit ce qu'il a fait ;
 * les règles qu'il retient s'appliquent à tous ses travaux suivants, et se retirent d'ici.
 */
export type Agent = { key: string; name: string; jobTitle: string; portrait: string; office: "com" | "seo" | "sea"; chief: boolean };
type Reply = { agent: Agent; state: "attente" | "ok" | "echec"; text: string; noted: string[] };

const MAX = 24_000;
const OFFICE: { value: Agent["office"]; label: string }[] = [
  { value: "com", label: "💼 Commercial" },
  { value: "seo", label: "🔎 SEO & GEO" },
  { value: "sea", label: "📣 Publicité" },
];

export function AgentsPanel({ agents, rules, chats }: { agents: Agent[]; rules: DirectionRule[]; chats: Record<string, ChatMessage[]> }) {
  const router = useRouter();
  const [to, setTo] = useState<string>("tous");
  const [text, setText] = useState("");
  const [replies, setReplies] = useState<Reply[]>([]);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const busy = replies.some((r) => r.state === "attente");

  const targets = useMemo(() => (to === "tous" ? agents.filter((a) => a.chief) : to.startsWith("bureau:") ? agents.filter((a) => a.chief && a.office === to.slice(7)) : agents.filter((a) => a.key === to)), [to, agents]);
  const single = targets.length === 1 && !to.startsWith("bureau:") && to !== "tous" ? targets[0] : null;
  const past = single ? (chats[single.key] ?? []).slice(-6) : [];

  const attach = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      const content = (await f.text()).trim();
      const next = [text.trim(), content].filter(Boolean).join("\n\n");
      if (next.length > MAX) return setError(`Ce texte est trop long : ${next.length.toLocaleString("fr-FR")} caractères, ${MAX.toLocaleString("fr-FR")} au plus.`);
      setText(next);
    } catch {
      setError("Ce fichier n'a pas pu être lu.");
    } finally {
      if (file.current) file.current.value = "";
    }
  };

  const send = async () => {
    const message = text.trim();
    if (!message || busy || !targets.length) return;
    setError(null);
    setReplies(targets.map((agent) => ({ agent, state: "attente", text: "", noted: [] })));
    const set = (key: string, r: Partial<Reply>) => setReplies((all) => all.map((x) => (x.agent.key === key ? { ...x, ...r } : x)));
    const results = await Promise.all(
      targets.map(async (agent) => {
        try {
          const res = await fetch("/api/admin/ai-team/chat", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ member: agent.key, text: message, wholeTeam: !single }) });
          const data = (await res.json().catch(() => ({}))) as { answer?: string; noted?: string[]; error?: string };
          if (!res.ok || !data.answer) throw new Error(data.error ?? "La réponse n'a pas pu être obtenue.");
          set(agent.key, { state: "ok", text: data.answer, noted: data.noted ?? [] });
          return true;
        } catch (e) {
          set(agent.key, { state: "echec", text: e instanceof Error ? e.message : "La réponse n'a pas pu être obtenue." });
          return false;
        }
      }),
    );
    // Le message reste dans le champ si un agent ne l'a pas reçu : on peut le lui renvoyer.
    if (results.every(Boolean)) setText("");
    router.refresh();
  };

  const dropRule = async (id: string) => {
    const err = await postJson("/api/admin/ai-team/chat", { dropRule: id }, "Pas enregistré, réessayez.");
    if (err) setError(err);
    else router.refresh();
  };

  return (
    <section className="mt-agents" aria-label="Parler aux agents">
      <header className="mt-agents__head">
        <h2>💬 Parler aux agents</h2>
        <p>Dites ce qui ne va pas : ils relisent leurs tâches, les retirent, les corrigent ou en ajoutent, et retiennent vos règles.</p>
      </header>
      <div className="mt-agents__to">
        <label htmlFor="mt-agents-to">À</label>
        <select id="mt-agents-to" value={to} onChange={(e) => setTo(e.target.value)} disabled={busy}>
          <option value="tous">Toute l&apos;équipe ({agents.length} agents)</option>
          {OFFICE.map((o) => (
            <optgroup key={o.value} label={o.label}>
              <option value={`bureau:${o.value}`}>Tout le bureau {o.label.replace(/^\S+ /, "")}</option>
              {agents
                .filter((a) => a.office === o.value)
                .map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.name} — {a.jobTitle}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <span className="mt-agents__who">
          {targets.map((a) => (
            <Portrait key={a.key} portrait={a.portrait} size={26} title={a.name} />
          ))}
          {!single && targets.length > 0 && <small>{targets.map((a) => a.name).join(", ")} {targets.length > 1 ? "revoient" : "revoit"} les tâches de {targets.length > 1 ? "leur" : "son"} équipe</small>}
        </span>
      </div>
      {past.length > 0 && (
        <details className="mt-more">
          <summary>Vos derniers échanges avec {single!.name}</summary>
          {past.map((m) => (
            <div key={m.id} className="mt-more__item">
              <h4>{m.from === "agent" ? single!.name : "Vous"}</h4>
              <p>{m.text.length > 900 ? `${m.text.slice(0, 900)}…` : m.text}</p>
            </div>
          ))}
        </details>
      )}
      <textarea className="mt-agents__text" aria-label="Votre message aux agents" rows={4} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} placeholder="Exemple : Gagneraud a déjà un appel prévu, retire ta tâche. Ou collez ici un compte rendu complet." />
      <div className="mt-agents__bar">
        <button type="button" className="an-btn rdm-btn--primary" onClick={() => void send()} disabled={busy || !text.trim() || !targets.length}>
          {busy ? "Ils relisent leurs tâches…" : "Envoyer"}
        </button>
        <button type="button" className="an-btn" onClick={() => file.current?.click()} disabled={busy}>
          📎 Joindre un texte (.md, .txt)
        </button>
        <input ref={file} type="file" accept=".md,.txt,text/plain,text/markdown" hidden onChange={(e) => void attach(e.target.files?.[0])} />
        <span className="mt-hint">{busy ? "Une à trois minutes : gardez la page ouverte." : text.length > 1_000 ? `${text.length.toLocaleString("fr-FR")} / ${MAX.toLocaleString("fr-FR")} caractères` : ""}</span>
      </div>
      {error && <p className="mt-error">{error}</p>}
      {replies.length > 0 && (
        <ul className="mt-agents__replies" aria-live="polite">
          {replies.map((r) => (
            <li key={r.agent.key} className={`mt-agents__reply mt-agents__reply--${r.state}`}>
              <Portrait portrait={r.agent.portrait} size={34} title={r.agent.name} />
              <div>
                <strong>{r.agent.name}</strong>
                {r.state === "attente" ? <p className="mt-hint">relit ses tâches…</p> : <p className={r.state === "echec" ? "mt-error" : undefined}>{r.text.replace(/\*\*/g, "")}</p>}
                {r.noted.length > 0 && (
                  <ul className="ait-noted">
                    {r.noted.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                )}
                {r.state === "ok" && r.noted.length === 0 && <p className="mt-hint">Aucune tâche changée.</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {rules.length > 0 && (
        <details className="mt-more">
          <summary>📌 Vos consignes en vigueur ({rules.length})</summary>
          <ul className="mt-agents__rules">
            {rules.map((r) => (
              <li key={r.id}>
                <span>
                  <strong>{OFFICE.find((o) => o.value === r.office)?.label} · {r.to}</strong> — {r.text}
                </span>
                <button type="button" className="mt-link" onClick={() => void dropRule(r.id)}>
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
