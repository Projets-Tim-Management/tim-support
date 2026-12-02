"use client";

import { useMemo, useState } from "react";

import type { Recipient } from "@/modules/marketing/lib/mass-email";
import type { DirectoryEntry } from "@/modules/marketing/lib/mass-email-server";
import { clientPhase, clientStatusMeta } from "@/modules/partner/lib/clientStatus";
import { PROFILS } from "@/modules/partner/lib/pricing";

/**
 * Carnet d'adresses de l'e-mail de masse : tous les contacts de la base, à
 * cibler par PHASE de la fiche (clients, en test, prospects…) et par PROFIL de
 * l'utilisateur (admins, conducteurs, chefs…), plusieurs à la fois dans chaque
 * cas (03/12/2026). La liste qui correspond arrive cochée : on décoche ceux à
 * qui l'on ne veut pas écrire, puis on ajoute.
 *
 * Les phases plutôt que les onze statuts : on écrit « aux clients » ou « aux
 * prospects », rarement « aux fiches en attente longue ». Le statut exact reste
 * affiché sur chaque ligne.
 *
 * Un désinscrit est montré, grisé : le cacher ferait croire qu'il manque dans
 * la base, et l'ajouter serait inutile (l'envoi le saute de toute façon). Un
 * utilisateur « Inactif dans TIM » est écarté, sauf si on le demande.
 */

type Phase = "client" | "test" | "pipeline" | "fin" | "sans-fiche";

const PHASES: { key: Phase; label: string; match: (e: DirectoryEntry) => boolean }[] = [
  { key: "client", label: "Clients", match: (e) => Boolean(e.status) && clientPhase(e.status) === "client" },
  { key: "test", label: "En test / signature", match: (e) => Boolean(e.status) && ["test", "signature"].includes(clientPhase(e.status) ?? "") },
  { key: "pipeline", label: "Prospects", match: (e) => Boolean(e.status) && clientPhase(e.status) === "pipeline" },
  { key: "fin", label: "Perdus / archivés", match: (e) => Boolean(e.status) && clientPhase(e.status) === "fin" },
  { key: "sans-fiche", label: "Sans fiche", match: (e) => !e.status },
];

/** Les profils de licence, plus les adresses qui n'en ont pas (adresse de la fiche, compte de l'espace client…). */
const NO_PROFILE = "sans-profil";
const PROFILES = [...PROFILS.map((p) => ({ key: p.key as string, label: p.label })), { key: NO_PROFILE, label: "Sans profil" }];
const profileOf = (e: DirectoryEntry) => e.profile ?? NO_PROFILE;
const profileLabel = new Map(PROFILES.map((p) => [p.key, p.label]));

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Le contact entre-t-il dans les phases / profils cochés ? Ensemble vide = pas de filtre ; plusieurs = l'un OU l'autre. */
const inPhases = (e: DirectoryEntry, set: Set<Phase>) => set.size === 0 || PHASES.some((p) => set.has(p.key) && p.match(e));
const inProfiles = (e: DirectoryEntry, set: Set<string>) => set.size === 0 || set.has(profileOf(e));

/** Ajoute ou retire une valeur d'un ensemble, sans le muter. */
const flip = <T,>(set: Set<T>, value: T) => {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
};

export default function ContactPicker({
  directory,
  already,
  onAdd,
  onClose,
}: {
  directory: DirectoryEntry[];
  /** Adresses déjà dans la liste d'envoi. */
  already: Set<string>;
  onAdd: (list: Recipient[]) => void;
  onClose: () => void;
}) {
  // Vides = sans filtre. Plusieurs valeurs = l'une OU l'autre.
  const [phases, setPhases] = useState<Set<Phase>>(new Set(["client"]));
  const [profiles, setProfiles] = useState<Set<string>>(new Set());
  const [withInactive, setWithInactive] = useState(false);
  const [query, setQuery] = useState("");
  // La liste filtrée arrive cochée : on retient seulement ceux qu'on a décochés.
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());

  // Les contacts retenus par l'état (actif / inactif) : la base des deux filtres et de leurs compteurs.
  const pool = useMemo(() => directory.filter((e) => withInactive || !e.inactive), [directory, withInactive]);

  // Chaque compteur tient compte de l'AUTRE filtre : « Conducteurs 12 » parmi les clients cochés.
  const phaseCounts = useMemo(() => new Map(PHASES.map((p) => [p.key, pool.filter((e) => p.match(e) && inProfiles(e, profiles)).length])), [pool, profiles]);
  const profileCounts = useMemo(() => new Map(PROFILES.map((p) => [p.key, pool.filter((e) => profileOf(e) === p.key && inPhases(e, phases)).length])), [pool, phases]);

  const rows = useMemo(() => {
    const q = norm(query.trim());
    return pool.filter((e) => inPhases(e, phases) && inProfiles(e, profiles) && (!q || norm(`${e.name ?? ""} ${e.company ?? ""} ${e.email}`).includes(q)));
  }, [pool, phases, profiles, query]);

  const selectable = rows.filter((e) => !e.suppressed && !already.has(e.email));
  const selected = selectable.filter((e) => !unchecked.has(e.email));
  const allChecked = selectable.length > 0 && selected.length === selectable.length;

  const toggleAll = () =>
    setUnchecked((prev) => {
      const next = new Set(prev);
      for (const e of selectable) {
        if (allChecked) next.add(e.email);
        else next.delete(e.email);
      }
      return next;
    });

  const add = () => {
    onAdd(selected.map((e) => ({ email: e.email, firstName: e.firstName })));
    setUnchecked(new Set());
  };

  const chips = <K extends string>(items: { key: K; label: string }[], set: Set<K>, counts: Map<K, number>, onFlip: (k: K) => void, onAll: () => void, label: string) => (
    <div className="contact-picker__filters" role="group" aria-label={label}>
      <span className="contact-picker__filters-label">{label}</span>
      <button type="button" aria-pressed={set.size === 0} className={`contact-picker__filter ${set.size === 0 ? "is-active" : ""}`} onClick={onAll}>
        Tous
      </button>
      {items
        .filter((i) => set.has(i.key) || (counts.get(i.key) ?? 0) > 0)
        .map((i) => (
          <button key={i.key} type="button" aria-pressed={set.has(i.key)} className={`contact-picker__filter ${set.has(i.key) ? "is-active" : ""}`} onClick={() => onFlip(i.key)}>
            {i.label} <span>{counts.get(i.key) ?? 0}</span>
          </button>
        ))}
    </div>
  );

  return (
    <div className="contact-picker">
      <div className="contact-picker__top">
        <input
          className="contact-picker__search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un nom, une société, une adresse…"
          autoFocus
        />
        <button type="button" className="mass-mail__link" onClick={onClose}>
          Fermer
        </button>
      </div>

      {chips(PHASES, phases, phaseCounts, (k) => setPhases((s) => flip(s, k)), () => setPhases(new Set()), "Fiches")}
      {chips(PROFILES, profiles, profileCounts, (k) => setProfiles((s) => flip(s, k)), () => setProfiles(new Set()), "Profils")}
      <label className="contact-picker__inactive">
        <input type="checkbox" checked={withInactive} onChange={(e) => setWithInactive(e.target.checked)} />
        Inclure les utilisateurs « Inactif dans TIM »
      </label>

      <div className="contact-picker__head">
        <label className="contact-picker__check">
          <input type="checkbox" checked={allChecked} disabled={selectable.length === 0} onChange={toggleAll} />
          Tout cocher ({selectable.length})
        </label>
        <span className="mass-mail__hint">
          {rows.length} contact{rows.length > 1 ? "s" : ""} · décochez ceux à qui vous ne voulez pas écrire
        </span>
      </div>

      <ul className="contact-picker__list">
        {rows.length === 0 && <li className="contact-picker__empty">Aucun contact ne correspond.</li>}
        {rows.map((e) => {
          const added = already.has(e.email);
          const meta = clientStatusMeta(e.status);
          const disabled = added || e.suppressed;
          return (
            <li key={e.email} className={disabled ? "is-disabled" : ""}>
              <label className="contact-picker__row">
                <input type="checkbox" checked={added || (!e.suppressed && !unchecked.has(e.email))} disabled={disabled} onChange={() => setUnchecked((s) => flip(s, e.email))} />
                <span className="contact-picker__who">
                  <strong>{e.name ?? e.email}</strong>
                  <span>
                    {e.name ? e.email : (e.company ?? "")}
                    {e.principal ? " · Contact principal" : e.profile ? ` · ${profileLabel.get(e.profile) ?? e.profile}` : ""}
                    {e.inactive ? " · inactif dans TIM" : ""}
                  </span>
                </span>
                <span className="contact-picker__company">{e.name ? (e.company ?? "") : ""}</span>
                {e.suppressed ? (
                  <span className="contact-picker__status is-off">Désinscrit</span>
                ) : added ? (
                  <span className="contact-picker__status is-off">Ajouté</span>
                ) : meta ? (
                  <span className="contact-picker__status" style={{ color: meta.color, background: meta.bg }}>
                    {meta.label}
                  </span>
                ) : (
                  <span />
                )}
              </label>
            </li>
          );
        })}
      </ul>

      <div className="contact-picker__foot">
        <span className="mass-mail__hint">
          {selected.length} sélectionné{selected.length > 1 ? "s" : ""}
        </span>
        <button type="button" className="mass-mail__btn is-primary" disabled={selected.length === 0} onClick={add}>
          Ajouter {selected.length || ""} contact{selected.length > 1 ? "s" : ""}
        </button>
      </div>
    </div>
  );
}
