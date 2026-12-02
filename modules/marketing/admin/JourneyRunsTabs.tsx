"use client";

import { useListQuery } from "@payloadcms/ui";
import { useEffect, useRef } from "react";

import { CLOSED_STATUSES } from "@/modules/marketing/lib/due-emails";
import { PRODUCTION_KEY, TEST_RUN_WHERE } from "@/modules/marketing/lib/journey";

/**
 * Onglets au-dessus de la liste des parcours (beforeListTable) : « Phase de
 * test » et « Mise en production » sont deux parcours successifs d'un même
 * client — les mélanger faisait apparaître chaque client deux fois, avec des
 * colonnes (dates du test) qui ne valent que pour l'un des deux.
 *
 * « Phase de test » est l'onglet par défaut : sans filtre de parcours dans
 * l'adresse, la liste s'y place d'elle-même.
 *
 * Les deux premiers onglets ne montrent que les parcours OUVERTS ; « Terminés »
 * (02/12/2026) range les parcours gagnés, perdus ou annulés : un client qui n'a
 * pas donné suite sort de la liste, sans perdre son historique.
 */
const OPEN = { status: { not_in: CLOSED_STATUSES } };
const TABS = [
  { key: "test", label: "Phase de test", where: { and: [TEST_RUN_WHERE, OPEN] } },
  { key: "production", label: "Mise en production", where: { and: [{ journeyKey: { equals: PRODUCTION_KEY } }, OPEN] } },
  { key: "termines", label: "Terminés", where: { status: { in: CLOSED_STATUSES } } },
] as const;

type Where = Record<string, unknown>;

/**
 * Le filtre courant SANS condition de parcours (`journeyKey`) ni de statut :
 * c'est l'onglet qui les porte (ouverts ou terminés) — un filtre de statut posé
 * à la main est remplacé par celui de l'onglet choisi. Les autres filtres
 * restent. null s'il ne reste rien.
 */
function withoutJourney(where: unknown): Where | null {
  if (!where || typeof where !== "object") return null;
  const out: Where = {};
  for (const [k, v] of Object.entries(where as Where)) {
    if (k === "journeyKey" || k === "status") continue;
    if ((k === "and" || k === "or") && Array.isArray(v)) {
      const kept = v.map(withoutJourney).filter((w): w is Where => w !== null);
      if (kept.length) out[k] = kept;
    } else out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Les valeurs d'un filtre « statut est l'un de » du filtre courant. L'adresse les
 * rend parfois en objet à clés numériques ({ "0": …, "1": … }) plutôt qu'en liste.
 */
function statusIn(where: unknown): string[] | null {
  if (!where || typeof where !== "object") return null;
  for (const [k, v] of Object.entries(where as Where)) {
    if (k === "status" && v && typeof v === "object" && "in" in v) {
      const list = (v as { in: unknown }).in;
      return (Array.isArray(list) ? list : list && typeof list === "object" ? Object.values(list) : [list]).map(String);
    }
    if (k === "and" || k === "or") {
      for (const sub of Array.isArray(v) ? v : v && typeof v === "object" ? Object.values(v) : []) {
        const found = statusIn(sub);
        if (found) return found;
      }
    }
  }
  return null;
}

/** « Terminés » : exactement les statuts clos — un filtre de statut posé à la main n'allume pas l'onglet. */
const isClosedTab = (where: unknown) => {
  const values = statusIn(where);
  return values != null && values.length === CLOSED_STATUSES.length && CLOSED_STATUSES.every((s) => values.includes(s));
};

/**
 * Filtre de l'onglet + filtres de l'utilisateur (la recherche vit à part).
 * Un `and` déjà seul en tête est déplié : sans cela, chaque clic d'onglet
 * emboîtait le filtre un niveau plus bas.
 */
const tabWhere = (current: unknown, tab: Where): Where => {
  const rest = withoutJourney(current);
  if (!rest) return tab;
  const keys = Object.keys(rest);
  const kept = keys.length === 1 && keys[0] === "and" && Array.isArray(rest.and) ? (rest.and as Where[]) : [rest];
  return { and: [...kept, tab] };
};

export function JourneyRunsTabs() {
  const { query, refineListData } = useListQuery();
  const raw = JSON.stringify(query?.where ?? {});
  const active = isClosedTab(query?.where)
    ? "termines"
    : raw.includes(PRODUCTION_KEY)
      ? "production"
      : raw.includes("phase-de-test")
        ? "test"
        : null;
  const placed = useRef(false);

  // Onglet par défaut, une seule fois à l'arrivée.
  useEffect(() => {
    if (placed.current || active) return;
    placed.current = true;
    void refineListData({ where: tabWhere(query?.where, TABS[0].where) as never, page: 1 });
  }, [active, refineListData, query?.where]);

  return (
    <nav className="tim-status-tabs" aria-label="Type de parcours">
      {TABS.map((t) => (
        <button
          key={t.key}
          type="button"
          className={`tim-status-tab${active === t.key ? " tim-status-tab--active" : ""}`}
          aria-pressed={active === t.key}
          onClick={() => void refineListData({ where: tabWhere(query?.where, t.where) as never, page: 1 })}
        >
          {t.label}
        </button>
      ))}
    </nav>
  );
}
