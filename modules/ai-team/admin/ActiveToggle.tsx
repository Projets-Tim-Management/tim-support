"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * La case « en service » d'un membre de l'équipe IA, sur l'organigramme.
 *
 * Chaque chef a la sienne : décochée, toute son équipe s'arrête (le contrôle de
 * budget refuse toute dépense de l'équipe, voir assertAdsBudget). La case d'un
 * sous-agent est alors figée : on ne rallume pas un agent sans son chef.
 *
 * Elle écrit la fiche par l'API de Payload (`/payload-api`) : c'est le contrôle
 * d'accès de la collection qui décide — seule la direction peut modifier. La
 * page se relit ensuite (router.refresh) pour que les pastilles suivent.
 */
export function ActiveToggle({
  id,
  name,
  active,
  chief = false,
  lockedBy = null,
}: {
  id: number | string;
  name: string;
  active: boolean;
  /** Carte d'un chef : sa pause arrête toute son équipe — la case le dit. */
  chief?: boolean;
  /** Le chef en pause d'un sous-agent : la case est figée, c'est le chef qu'il faut remettre en service. */
  lockedBy?: string | null;
}) {
  const router = useRouter();
  const [on, setOn] = useState(active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Ce que montre la case : en service seulement si son chef l'est aussi. */
  const shown = on && !lockedBy;

  const toggle = async () => {
    if (lockedBy) return;
    const next = !on;
    setOn(next);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/payload-api/ai-team-members/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
      router.refresh();
    } catch {
      setOn(!next);
      setError("Pas enregistré, réessayez.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="ait-toggle-wrap">
      <button
        type="button"
        role="switch"
        aria-checked={shown}
        aria-label={`${name} : ${shown ? "en service" : "en pause"}`}
        className={`ait-toggle${shown ? " ait-toggle--on" : ""}`}
        onClick={toggle}
        disabled={busy || Boolean(lockedBy)}
        title={lockedBy ? `${lockedBy}, son chef, est en pause : remettez-le en service d'abord.` : undefined}
      >
        <span className="ait-toggle__track" aria-hidden>
          <span className="ait-toggle__thumb" />
        </span>
        <span className="ait-toggle__label">
          {lockedBy ? `En pause avec ${lockedBy}` : on ? (chief ? "En service, avec son équipe" : "En service") : chief ? "En pause, toute l'équipe" : "En pause"}
        </span>
      </button>
      {error && <span className="ait-toggle__error">{error}</span>}
    </span>
  );
}
