"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Dialog, Field, Seg } from "@/modules/marketing/admin/email-design-ui";
import { renderDesign } from "@/modules/marketing/lib/email-design/render";
import type { Design } from "@/modules/marketing/lib/email-design/types";
import { isEmailAddress, MAX_TEST_TO, personalize } from "@/modules/marketing/lib/mass-email";
import { GMAIL_CLIP_BYTES, htmlBytes } from "@/modules/marketing/lib/mass-email-pacing";

/**
 * Les deux fenêtres de l'éditeur de designs (03/12/2026) : « Générer avec
 * Claude », et l'aperçu (Web / Téléphone) avec l'envoi d'un test. Chacune garde
 * son propre état : l'éditeur ne connaît que leur ouverture et leur résultat.
 */

export type Generated = { name?: string; subject?: string; preheader?: string; design: Design; costEur?: number };

/** Claude compose un design à partir d'une demande ; `onDone` reçoit le résultat et le mode choisi. */
export function ClaudeDialog({ onDone, onClose }: { onDone: (g: Generated, mode: "replace" | "append") => void; onClose: () => void }) {
  const [brief, setBrief] = useState("");
  const [mode, setMode] = useState<"replace" | "append">("replace");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/email-designs/generate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief }),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<Generated> & { error?: string };
      if (!res.ok || !json.design) throw new Error(json.error ?? "La génération a échoué.");
      onDone(json as Generated, mode);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog label="Générer avec Claude" panelClassName="ed-ai" locked={busy} onClose={onClose}>
      <header className="ed-preview__head">
        <div>
          <strong>✨ Générer avec Claude</strong>
          <span>Claude compose l&apos;e-mail entier avec les blocs de l&apos;éditeur. Vous l&apos;ajustez ensuite.</span>
        </div>
        <button type="button" className="ed-link" disabled={busy} onClick={onClose}>
          Fermer ✕
        </button>
      </header>
      <div className="ed-ai__body">
        <Field
          label="Votre texte ou votre idée"
          hint="Ce que l'e-mail annonce, à qui, les points à mettre en avant, le lien du bouton… Un texte déjà rédigé convient aussi : Claude le met en forme. Les images s'ajoutent ensuite, depuis la médiathèque."
        >
          <textarea
            className="ed-input ed-input--area"
            rows={10}
            autoFocus
            value={brief}
            placeholder="Ex. : Annoncer aux clients la nouvelle messagerie, sur mobile et sur le web : une conversation par chantier, les photos et PDF partagés, les groupes. Ton enthousiaste, bouton vers la fiche « Échanger avec son équipe dans les Messages »."
            onChange={(e) => setBrief(e.target.value)}
          />
        </Field>
        <Field label="Le résultat">
          <Seg value={mode} onChange={setMode} options={[{ value: "replace", label: "Remplace le design" }, { value: "append", label: "S'ajoute à la suite" }]} />
        </Field>
        {error && <p className="ed-field__error">{error}</p>}
      </div>
      <footer className="ed-ai__foot">
        <span className="ed-field__hint">{busy ? "Claude compose l'e-mail… (20 à 60 secondes)" : "Quelques centimes par génération, affichés après."}</span>
        <button type="button" className="ed-btn ed-btn--primary" disabled={busy || brief.trim().length < 10} onClick={() => void generate()}>
          {busy ? "Génération…" : "Générer"}
        </button>
      </footer>
    </Dialog>
  );
}

/** Le téléphone de l'aperçu : écran de 375 × 780 px (un iPhone), boîtier de 6 px. */
const PHONE = { w: 375 + 12, h: 780 + 12 };
type Admin = { email: string; name: string };

/** L'aperçu de l'e-mail entier (Web ou Téléphone), et l'envoi d'un test aux administrateurs ou à d'autres adresses. */
export function PreviewDialog({ design, subject, preheader, onClose }: { design: Design; subject: string; preheader: string; onClose: () => void }) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const html = useMemo(
    () => renderDesign(design, { subject, preheader, firstName: "Prénom", recipientEmail: "exemple@exemple.fr", unsubscribeUrl: "https://support.tim-management.co/desinscription" }).html,
    [design, subject, preheader],
  );
  // Au-delà, Gmail coupe l'e-mail (« Message tronqué ») et masque son pied, donc la désinscription.
  const sizeKb = Math.round(htmlBytes(html) / 1024);
  const clipped = htmlBytes(html) > GMAIL_CLIP_BYTES;

  // Le téléphone se réduit pour tenir dans la fenêtre ; son écran garde la largeur réelle (375 px).
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = stageRef.current;
    if (device !== "mobile" || !el) return;
    const fit = () => setScale(Math.min(1, (el.clientHeight - 32) / PHONE.h, (el.clientWidth - 32) / PHONE.w));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [device]);

  // Le test : les administrateurs du support, cochés par défaut, et des adresses ajoutées.
  const [admins, setAdmins] = useState<Admin[] | null>(null);
  const [to, setTo] = useState<string[]>([]);
  // Les adresses ajoutées à la main restent proposées même décochées.
  const [extra, setExtra] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<{ busy: boolean; ok: boolean | null; text: string | null }>({ busy: false, ok: null, text: null });
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/email-designs/test", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { admins: [] }))
      .then((j: { admins?: Admin[] }) => {
        if (cancelled) return;
        setAdmins(j.admins ?? []);
        setTo((cur) => (cur.length ? cur : (j.admins ?? []).slice(0, MAX_TEST_TO).map((a) => a.email)));
      })
      .catch(() => !cancelled && setAdmins([]));
    return () => {
      cancelled = true;
    };
  }, []);
  const adminByEmail = useMemo(() => new Map((admins ?? []).map((a) => [a.email, a])), [admins]);
  const addresses = useMemo(() => [...new Set([...adminByEmail.keys(), ...extra])], [adminByEmail, extra]);

  const addDraft = () => {
    const found = draft.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(isEmailAddress);
    if (found.length) {
      setExtra((cur) => [...new Set([...cur, ...found])]);
      setTo((cur) => [...new Set([...cur, ...found])]);
    }
    setDraft("");
  };

  const sendTest = async () => {
    setResult({ busy: true, ok: null, text: null });
    try {
      const res = await fetch("/api/admin/email-designs/test", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ design, subject, preheader, to }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; sent?: string[]; failed?: string[]; from?: string };
      if (!res.ok) throw new Error(json.error ?? "Le test n'est pas parti.");
      const sent = json.sent ?? [];
      const failed = json.failed ?? [];
      setResult({
        busy: false,
        ok: failed.length === 0,
        text: `Test envoyé à ${sent.length} adresse${sent.length > 1 ? "s" : ""} depuis ${json.from}${failed.length ? ` — non parti vers ${failed.join(", ")}` : ""}.`,
      });
    } catch (e) {
      setResult({ busy: false, ok: false, text: (e as Error).message });
    }
  };

  return (
    <Dialog label="Aperçu de l'e-mail" panelClassName="ed-preview__panel" locked={result.busy} onClose={onClose}>
      <header className="ed-preview__head">
        <div>
          <strong>{personalize(subject, "Prénom") || "(sans objet)"}</strong>
          <span>{preheader}</span>
          {clipped && <span className="ed-test__result">⚠️ {sizeKb} Ko : Gmail coupera cet e-mail et masquera la désinscription. Retirez des blocs.</span>}
        </div>
        <Seg value={device} onChange={setDevice} options={[{ value: "desktop", label: "🖥️ Web" }, { value: "mobile", label: "📱 Téléphone" }]} />
        <button type="button" className="ed-link" onClick={onClose}>
          Fermer ✕
        </button>
      </header>
      {device === "mobile" ? (
        <div className="ed-preview__stage is-mobile" ref={stageRef}>
          {/* Le téléphone de la documentation (components/features/DocMedia) : boîtier fin à liseré,
              boutons sur la tranche. L'écran garde 375 px : réduit à l'affichage, jamais au rendu. */}
          <div className="ed-phone-box" style={{ width: PHONE.w * scale, height: PHONE.h * scale }}>
            <div className="ed-phone" style={{ transform: `scale(${scale})` }}>
              <span aria-hidden className="ed-phone__btn" style={{ left: -2, top: 120, height: 28 }} />
              <span aria-hidden className="ed-phone__btn" style={{ left: -2, top: 170, height: 52 }} />
              <span aria-hidden className="ed-phone__btn" style={{ left: -2, top: 232, height: 52 }} />
              <span aria-hidden className="ed-phone__btn" style={{ right: -2, top: 186, height: 80 }} />
              <div className="ed-phone__screen">
                <iframe title="Aperçu de l'e-mail sur téléphone" className="ed-preview__frame" srcDoc={html} sandbox="" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="ed-preview__stage">
          <iframe title="Aperçu de l'e-mail" className="ed-preview__frame" srcDoc={html} sandbox="" />
        </div>
      )}
      <footer className="ed-test">
        <div className="ed-test__head">
          <strong>✉️ Envoyer un test</strong>
          <span className="ed-field__hint">Le design tel qu&apos;il est à l&apos;écran, même non enregistré. Objet précédé de « [Test] ».</span>
        </div>
        <div className="ed-test__chips">
          {admins === null && <span className="ed-field__hint">Chargement des administrateurs…</span>}
          {addresses.map((email) => {
            const on = to.includes(email);
            return (
              <label key={email} className={`ed-test__chip${on ? " is-on" : ""}`} title={email}>
                <input type="checkbox" checked={on} onChange={() => setTo((cur) => (on ? cur.filter((e) => e !== email) : [...cur, email]))} />
                {adminByEmail.get(email)?.name ?? email}
              </label>
            );
          })}
        </div>
        <div className="ed-test__row">
          <input
            className="ed-input"
            value={draft}
            placeholder="Ajouter une adresse (Entrée)"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addDraft();
              }
            }}
            onBlur={addDraft}
          />
          <button type="button" className="ed-btn ed-btn--primary" disabled={result.busy || to.length === 0 || to.length > MAX_TEST_TO} onClick={() => void sendTest()}>
            {result.busy ? "Envoi…" : `Envoyer le test${to.length ? ` (${to.length})` : ""}`}
          </button>
        </div>
        {to.length > MAX_TEST_TO && <p className="ed-test__result">{MAX_TEST_TO} adresses au plus pour un test : décochez-en quelques-unes.</p>}
        {result.text && <p className={`ed-test__result${result.ok ? " is-ok" : ""}`}>{result.text}</p>}
      </footer>
    </Dialog>
  );
}
