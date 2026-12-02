"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { decodeCsvBytes } from "@/modules/marketing/lib/portal-csv";
import { parseTimUsersCsv, type CompanyChoice, type ImportRow, type ProfileChoice } from "@/modules/partner/lib/tim-users-import";

/**
 * L'import des utilisateurs TIM, en fenêtre par étapes (02/12/2026) : on dépose
 * le fichier, puis on valide une étape après l'autre — les entreprises, les
 * profils, la vérification — avant d'importer. Rien ne s'écrit avant
 * « Importer ». Les choix reviennent pré-remplis au fichier suivant.
 */

const API = "/api/admin/tim-users-import";
const CHUNK = 100;

type Analyse = {
  companies: { name: string; users: number; active: number; choice: CompanyChoice | null; remembered: boolean; hint: { id: string; domain: string } | null }[];
  profiles: { name: string; users: number; choice: ProfileChoice | null; remembered: boolean }[];
  clients: { id: string; name: string; status: string }[];
  supportProfiles: { key: string; label: string }[];
  lastImportAt: string | null;
  lastSummary: string | null;
};
type Plan = {
  counts: { create: number; update: number; same: number; skip: number };
  reasons: Record<string, number>;
  updates: { name: string; company: string; what: string }[];
  conflicts: { name: string; company: string }[];
};
type Done = { created: number; updated: number; errors: string[] };
type Step = "entreprises" | "profils" | "verification" | "termine";

const STEPS: { key: Step; label: string }[] = [
  { key: "entreprises", label: "Entreprises" },
  { key: "profils", label: "Profils" },
  { key: "verification", label: "Vérification" },
  { key: "termine", label: "Terminé" },
];

async function post<T>(body: unknown): Promise<T> {
  const res = await fetch(API, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error || `Erreur ${res.status}`);
  return json;
}

const fmt = (iso: string) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });

export default function TimUsersImportScreen() {
  const input = useRef<HTMLInputElement>(null);
  const [last, setLast] = useState<{ at: string | null; summary: string | null } | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [analyse, setAnalyse] = useState<Analyse | null>(null);
  const [step, setStep] = useState<Step>("entreprises");
  const [companies, setCompanies] = useState<Record<string, CompanyChoice>>({});
  const [profiles, setProfiles] = useState<Record<string, ProfileChoice>>({});
  const [skipTim, setSkipTim] = useState(true);
  const [onlyTodo, setOnlyTodo] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  // Le dernier import, affiché sur la page avant même de déposer un fichier.
  useEffect(() => {
    fetch(API, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { lastImportAt?: string | null; lastSummary?: string | null } | null) => j && setLast({ at: j.lastImportAt ?? null, summary: j.lastSummary ?? null }))
      .catch(() => undefined);
  }, []);

  const clientName = useMemo(() => new Map((analyse?.clients ?? []).map((c) => [c.id, c.name])), [analyse]);
  const todoCompanies = (analyse?.companies ?? []).filter((c) => !companies[c.name]).length;
  const todoProfiles = (analyse?.profiles ?? []).filter((p) => !profiles[p.name]).length;
  const open = analyse != null;

  const close = () => {
    if (busy?.startsWith("Import")) return;
    if (step !== "termine" && !window.confirm("Fermer sans importer ? Vos choix de cette fois ne seront pas gardés.")) return;
    setAnalyse(null);
    setPlan(null);
    setDone(null);
    setError(null);
  };

  const load = async (file: File) => {
    setError(null);
    setPlan(null);
    setDone(null);
    try {
      const parsed = parseTimUsersCsv(decodeCsvBytes(await file.arrayBuffer()));
      if (!parsed.length) throw new Error("Aucun utilisateur lisible dans ce fichier.");
      setBusy("Lecture du fichier…");
      const a = await post<Analyse>({ action: "analyse", rows: parsed });
      setFileName(file.name);
      setRows(parsed);
      setCompanies(Object.fromEntries(a.companies.flatMap((c) => (c.choice ? [[c.name, c.choice]] : []))));
      setProfiles(Object.fromEntries(a.profiles.flatMap((p) => (p.choice ? [[p.name, p.choice]] : []))));
      setOnlyTodo(false);
      setStep("entreprises");
      setAnalyse(a);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  // Un choix changé rend l'aperçu périmé.
  const choose = <T,>(set: (f: (m: Record<string, T>) => Record<string, T>) => void, key: string, value: string) => {
    setPlan(null);
    set((m) => {
      const next = { ...m };
      if (value) next[key] = value as T;
      else delete next[key];
      return next;
    });
  };

  const toVerification = async (skip = skipTim) => {
    setError(null);
    setStep("verification");
    setBusy("Calcul de ce que l'import va faire…");
    try {
      setPlan(await post<Plan>({ action: "plan", rows, companies, profiles, skipTimAccounts: skip }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const run = async () => {
    if (!plan) return;
    setError(null);
    const total: Done = { created: 0, updated: 0, errors: [] };
    const summary = `${fileName ?? "fichier"} : ${plan.counts.create} créés, ${plan.counts.update} mis à jour, ${plan.counts.same} inchangés, ${plan.counts.skip} écartés`;
    try {
      for (let i = 0; i < rows.length; i += CHUNK) {
        setBusy(`Import… ${Math.min(i + CHUNK, rows.length)} / ${rows.length}`);
        const r = await post<Done>({ action: "apply", rows, from: i, to: i + CHUNK, companies, profiles, skipTimAccounts: skipTim, last: i + CHUNK >= rows.length, summary });
        total.created += r.created;
        total.updated += r.updated;
        total.errors.push(...r.errors);
      }
      setLast({ at: new Date().toISOString(), summary });
    } catch (e) {
      setError(`${(e as Error).message} — ${total.created} créés et ${total.updated} mis à jour avant l'arrêt. Relancez le même fichier : rien ne sera créé deux fois.`);
    } finally {
      setDone(total);
      setStep("termine");
      setBusy(null);
    }
  };

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  return (
    <div className="tui">
      <section className="tui__card tui__drop">
        <p className="tui__hint">
          L&apos;export des comptes TIM en CSV, colonnes <code>id;email;first_name;last_name;Client;Profile;Etat</code>.
        </p>
        <button type="button" className="tui__btn tui__btn--primary" disabled={busy != null} onClick={() => input.current?.click()}>
          {busy && !open ? busy : "Importer un fichier"}
        </button>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
            e.target.value = "";
          }}
        />
        {last?.at && (
          <p className="tui__hint">
            Dernier import le {fmt(last.at)}
            {last.summary ? ` (${last.summary})` : ""}.
          </p>
        )}
        {error && !open && <p className="tui__error">{error}</p>}
      </section>

      {open &&
        createPortal(
          <div className="tui-modal" role="dialog" aria-modal="true" aria-label="Import des utilisateurs TIM">
            <div className="tui-modal__panel">
              <header className="tui-modal__head">
                <div>
                  <h2 className="tui-modal__title">Import des utilisateurs TIM</h2>
                  <p className="tui-modal__file">
                    {fileName} — {rows.length} utilisateurs ({rows.filter((r) => r.active).length} actifs), {analyse.companies.length} entreprises, {analyse.profiles.length} profils
                  </p>
                </div>
                <button type="button" className="tui-modal__close" onClick={close} aria-label="Fermer" disabled={busy?.startsWith("Import")}>
                  ✕
                </button>
              </header>

              <ol className="tui-steps">
                {STEPS.map((s, i) => (
                  <li key={s.key} className={`tui-steps__item${i === stepIndex ? " is-on" : ""}${i < stepIndex ? " is-done" : ""}`}>
                    <span className="tui-steps__dot">{i < stepIndex ? "✓" : i + 1}</span>
                    {s.label}
                  </li>
                ))}
              </ol>

              <div className="tui-modal__body">
                {step === "entreprises" && (
                  <>
                    <div className="tui__cardhead">
                      <p className="tui__hint">
                        Rattachez chaque entreprise du fichier à sa fiche, qu&apos;elle ait signé ou non, ou ignorez-la (comptes de test, démonstration…).
                        {todoCompanies > 0 && <span className="tui__todo">{todoCompanies} à choisir</span>}
                      </p>
                      <label className="tui__check">
                        <input type="checkbox" checked={onlyTodo} onChange={(e) => setOnlyTodo(e.target.checked)} /> Seulement celles à choisir
                      </label>
                    </div>
                    <table className="tui__table">
                      <thead>
                        <tr>
                          <th>Dans le fichier</th>
                          <th>Utilisateurs</th>
                          <th>Fiche du support</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analyse.companies
                          .filter((c) => !onlyTodo || !companies[c.name])
                          .map((c) => (
                            <tr key={c.name} className={companies[c.name] ? "" : "is-todo"}>
                              <td className="tui__name">{c.name}</td>
                              <td>
                                {c.users} <span className="tui__muted">({c.active} actifs)</span>
                              </td>
                              <td>
                                <select className="tui__select" value={companies[c.name] ?? ""} onChange={(e) => choose(setCompanies, c.name, e.target.value)}>
                                  <option value="">— À choisir —</option>
                                  <option value="ignore">Ignorer cette entreprise</option>
                                  {analyse.clients.map((cl) => (
                                    <option key={cl.id} value={cl.id}>
                                      {cl.name}
                                      {cl.status ? ` — ${cl.status}` : ""}
                                    </option>
                                  ))}
                                </select>
                                {c.hint && companies[c.name] !== c.hint.id && (
                                  <button type="button" className="tui__hintbtn" onClick={() => choose(setCompanies, c.name, c.hint!.id)}>
                                    Piste : {clientName.get(c.hint.id)} (même domaine {c.hint.domain})
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </>
                )}

                {step === "profils" && (
                  <>
                    <p className="tui__hint">
                      À quel profil de licence du support correspond chaque profil TIM (par exemple « Chef de chantier restreint » → Chef de chantier).
                      {todoProfiles > 0 && <span className="tui__todo">{todoProfiles} à choisir</span>}
                    </p>
                    <table className="tui__table">
                      <thead>
                        <tr>
                          <th>Profil dans TIM</th>
                          <th>Utilisateurs</th>
                          <th>Profil de licence</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analyse.profiles.map((p) => (
                          <tr key={p.name} className={profiles[p.name] ? "" : "is-todo"}>
                            <td className="tui__name">{p.name || "(vide)"}</td>
                            <td>{p.users}</td>
                            <td>
                              <select className="tui__select" value={profiles[p.name] ?? ""} onChange={(e) => choose(setProfiles, p.name, e.target.value)}>
                                <option value="">— À choisir —</option>
                                {analyse.supportProfiles.map((sp) => (
                                  <option key={sp.key} value={sp.key}>
                                    {sp.label}
                                  </option>
                                ))}
                                <option value="none">Importer sans profil</option>
                                <option value="ignore">Ignorer ces utilisateurs</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}

                {step === "verification" && (
                  <>
                    <label className="tui__check">
                      <input
                        type="checkbox"
                        checked={skipTim}
                        disabled={busy != null}
                        onChange={(e) => {
                          setSkipTim(e.target.checked);
                          void toVerification(e.target.checked);
                        }}
                      />{" "}
                      Écarter les comptes de l&apos;équipe TIM (adresses @tim-management.co, support…)
                    </label>
                    {plan && (
                      <div className="tui__plan">
                        <div className="tui__tiles">
                          <span className="tui__tile tui__tile--create">
                            <strong>{plan.counts.create}</strong> à créer
                          </span>
                          <span className="tui__tile tui__tile--update">
                            <strong>{plan.counts.update}</strong> à mettre à jour
                          </span>
                          <span className="tui__tile">
                            <strong>{plan.counts.same}</strong> déjà à jour
                          </span>
                          <span className="tui__tile">
                            <strong>{plan.counts.skip}</strong> écartés
                          </span>
                        </div>
                        {Object.keys(plan.reasons).length > 0 && (
                          <ul className="tui__list">
                            {Object.entries(plan.reasons).map(([r, n]) => (
                              <li key={r}>
                                {r} : {n}
                              </li>
                            ))}
                          </ul>
                        )}
                        {plan.conflicts.length > 0 && (
                          <details className="tui__details" open>
                            <summary>{plan.conflicts.length} utilisateur(s) déjà sur une autre fiche : non déplacés</summary>
                            <ul className="tui__list">
                              {plan.conflicts.map((c, i) => (
                                <li key={i}>
                                  {c.name} — {c.company}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                        {plan.updates.length > 0 && (
                          <details className="tui__details">
                            <summary>Le détail des mises à jour</summary>
                            <ul className="tui__list">
                              {plan.updates.map((u, i) => (
                                <li key={i}>
                                  {u.name} ({u.company}) : {u.what}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </div>
                    )}
                  </>
                )}

                {step === "termine" && done && (
                  <div className="tui__done">
                    <strong>
                      Import terminé : {done.created} utilisateur{done.created > 1 ? "s" : ""} créé{done.created > 1 ? "s" : ""}, {done.updated} mis à jour.
                    </strong>{" "}
                    Vos choix sont mémorisés pour le prochain fichier.
                    {done.errors.length > 0 && (
                      <details className="tui__details" open>
                        <summary>{done.errors.length} ligne(s) en erreur</summary>
                        <ul className="tui__list">
                          {done.errors.map((e, i) => (
                            <li key={i}>{e}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                )}

                {busy && <p className="tui__busy">{busy}</p>}
                {error && <p className="tui__error">{error}</p>}
              </div>

              <footer className="tui-modal__foot">
                {step === "entreprises" && (
                  <>
                    <span className="tui__warn">{todoCompanies > 0 ? `Encore ${todoCompanies} entreprise${todoCompanies > 1 ? "s" : ""} à rattacher ou ignorer.` : ""}</span>
                    <button type="button" className="tui__btn tui__btn--primary" disabled={todoCompanies > 0} onClick={() => setStep("profils")}>
                      Valider les entreprises →
                    </button>
                  </>
                )}
                {step === "profils" && (
                  <>
                    <button type="button" className="tui__btn" onClick={() => setStep("entreprises")}>
                      ← Entreprises
                    </button>
                    <span className="tui__warn">{todoProfiles > 0 ? `Encore ${todoProfiles} profil${todoProfiles > 1 ? "s" : ""} à choisir.` : ""}</span>
                    <button type="button" className="tui__btn tui__btn--primary" disabled={todoProfiles > 0} onClick={() => void toVerification()}>
                      Valider les profils →
                    </button>
                  </>
                )}
                {step === "verification" && (
                  <>
                    <button type="button" className="tui__btn" disabled={busy != null} onClick={() => setStep("profils")}>
                      ← Profils
                    </button>
                    <span />
                    <button
                      type="button"
                      className="tui__btn tui__btn--primary"
                      disabled={busy != null || !plan || plan.counts.create + plan.counts.update === 0}
                      onClick={() => void run()}
                    >
                      {plan && plan.counts.create + plan.counts.update === 0 ? "Rien à importer" : "Importer"}
                    </button>
                  </>
                )}
                {step === "termine" && (
                  <>
                    <span />
                    <span />
                    <button type="button" className="tui__btn tui__btn--primary" onClick={close}>
                      Fermer
                    </button>
                  </>
                )}
              </footer>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
