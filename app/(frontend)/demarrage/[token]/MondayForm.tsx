"use client";

import { useState } from "react";

import { mondayLabel } from "@/modules/partner/lib/test-start";

/**
 * Le choix du lundi : le lundi cliqué dans l'e-mail est présélectionné, il ne
 * reste qu'à confirmer. Les autres restent cliquables : on se trompe de ligne
 * sur un téléphone, et on peut changer d'avis entre le message et la page.
 */
export default function MondayForm({
  token,
  company,
  mondays,
  suggested,
}: {
  token: string;
  company: string | null;
  mondays: string[];
  suggested: string | null;
}) {
  const [choice, setChoice] = useState<string | null>(suggested);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    if (!choice) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/demarrage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, date: choice }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(
          json.error === "unavailable"
            ? "Ce lundi n'est plus disponible : choisissez-en un autre."
            : json.error === "already_started"
              ? "Votre phase de test est déjà programmée. Pour changer de date, répondez à notre e-mail."
              : "L'enregistrement a échoué. Répondez à notre e-mail, on lit tout.",
        );
      }
      setSaved(choice);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (saved) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16">
        <h1 className="text-2xl font-bold text-foreground">C&apos;est noté !</h1>
        <p className="mt-3 text-foreground">
          Votre phase de test démarre le <strong>{mondayLabel(saved)}</strong>.
        </p>
        <p className="mt-2 text-sm text-muted">
          Nous préparons tout et revenons vers vous avec les prochaines étapes.
        </p>
        <button
          type="button"
          onClick={() => setSaved(null)}
          className="mt-10 text-sm text-muted underline-offset-2 transition hover:text-foreground hover:underline"
        >
          Changer de lundi
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <h1 className="text-2xl font-bold text-foreground">Choisissez votre lundi</h1>
      <p className="mt-2 text-sm text-muted">
        {company ? `La phase de test de ${company} ` : "Votre phase de test "}
        dure 30 jours et commence toujours un lundi. Choisissez celui qui vous convient.
      </p>

      <div className="mt-6 flex flex-col gap-3">
        {mondays.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setChoice(m)}
            aria-pressed={choice === m}
            className={`rounded-xl border px-4 py-3 text-left font-semibold capitalize transition ${
              choice === m ? "border-primary bg-primary-light text-foreground" : "border-border text-foreground hover:bg-surface"
            }`}
          >
            {mondayLabel(m)}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={busy || !choice}
        onClick={() => void confirm()}
        className="mt-6 rounded-md bg-primary px-5 py-2.5 font-semibold text-white transition hover:bg-primary-dark disabled:opacity-50"
      >
        {busy ? "Envoi…" : "Confirmer ce lundi"}
      </button>

      {error && <p className="mt-4 rounded-md bg-danger-bg px-3 py-2 text-sm text-foreground">{error}</p>}
    </main>
  );
}
