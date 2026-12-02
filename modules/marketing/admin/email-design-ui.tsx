"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Les briques d'interface de l'éditeur de designs d'e-mail (03/12/2026) :
 * un réglage, un sélecteur à boutons, une fenêtre. Partagées par l'éditeur, ses
 * fenêtres et ses réglages, pour qu'un même geste ait partout le même dessin.
 */

/**
 * Un réglage : son nom, son contrôle, son aide.
 *
 * Un `div` et non un `label` : un clic sur le texte d'un `label` active le
 * premier bouton qu'il contient — cliquer « Alignement » choisissait « Gauche ».
 */
export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className="ed-field" role="group" aria-label={label}>
    <span className="ed-field__label">{label}</span>
    {children}
    {hint && <span className="ed-field__hint">{hint}</span>}
  </div>
);

/** Un choix parmi quelques valeurs, en boutons côte à côte. */
export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="ed-seg" role="group">
      {options.map((o) => (
        <button key={String(o.value)} type="button" className={o.value === value ? "is-on" : ""} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Une fenêtre : rattachée au document et non à la page, sinon la barre du haut
 * de l'admin, fixée, passe par-dessus. Un clic sur le fond ou Échap la ferme
 * (sauf `locked`, pendant un envoi).
 */
export function Dialog({ label, panelClassName, locked = false, onClose, children }: { label: string; panelClassName: string; locked?: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !locked && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [locked, onClose]);
  return createPortal(
    <div className="ed-overlay" role="dialog" aria-modal="true" aria-label={label} onClick={() => !locked && onClose()}>
      <div className={panelClassName} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
