"use client";

import { useState } from "react";

import { timStatePill } from "@/modules/partner/lib/contact-active";

/**
 * Colonne « Inactif dans TIM » des contacts d'une fiche (02/12/2026) : une
 * pastille « Actif » / « Inactif » qui bascule au clic, sans ouvrir le contact.
 * L'import des utilisateurs TIM la pose aussi quand l'état change dans le fichier.
 */
export function TimActiveCell({ cellData, rowData }: { cellData?: unknown; rowData?: { id?: number | string } }) {
  const [inactive, setInactive] = useState(cellData === true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const toggle = async (e: React.MouseEvent) => {
    // Le clic sur une ligne ouvre le contact : la pastille ne doit pas le faire.
    e.preventDefault();
    e.stopPropagation();
    if (rowData?.id == null || busy) return;
    const next = !inactive;
    setBusy(true);
    setFailed(false);
    setInactive(next);
    try {
      const res = await fetch(`/payload-api/client-contacts/${rowData.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timInactive: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      setInactive(!next);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const pill = timStatePill(inactive);
  return (
    <button
      type="button"
      className="tim-status-pill"
      onClick={(e) => void toggle(e)}
      disabled={busy}
      title={failed ? "Le changement n'a pas pu être enregistré." : inactive ? "Ne se sert plus de TIM — cliquer pour le remettre actif" : "Se sert de TIM — cliquer pour le passer inactif"}
      style={{
        border: 0,
        cursor: "pointer",
        ...pill.style,
        ...(failed ? { color: "var(--tim-red)" } : {}),
      }}
    >
      {pill.label}
    </button>
  );
}
