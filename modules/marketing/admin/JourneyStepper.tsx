"use client";

import { useAuth, useConfig, useDocumentInfo, useForm, useFormFields } from "@payloadcms/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { hasAdminRole } from "@/core/access";
import { EmailPreview } from "@/modules/marketing/admin/EmailPreview";
import { MailDateEditor } from "@/modules/marketing/admin/MailDateEditor";
import { Tooltip } from "@/modules/marketing/admin/Tooltip";
import { useSaveAfterDispatch } from "@/modules/marketing/admin/useSaveAfterDispatch";
import { CONDITION_LABEL, raisonSansObjet } from "@/modules/marketing/lib/due-emails";
import {
  AUDIENCE_LABEL,
  STEP_VALIDATION_EFFECT,
  STEPS_DONE_ON_SEND,
  SYSTEM_STEPS,
  attachEmailsToSteps,
  computeEmailSchedule,
  emailKind,
  emailScheduleLabel,
  JOURNEY_ACTORS,
  JOURNEY_PHASES,
  computeEndDate,
  isStepDone,
  isStepPending,
  firstActionableStep,
  tooEarlyToValidate,
  isAdminStep,
  isProductionRun,
  runStatusMeta,
  selfValidationDate,
  stepDueDate,
  stepTooltip,
} from "@/modules/marketing/lib/journey";

/**
 * Barre d'étapes d'une phase de test — l'écran principal de la fiche.
 *
 * Les étapes sont OBLIGATOIRES et SÉQUENTIELLES : une seule est « à valider »
 * à un instant donné (la première non faite), et seule la dernière validée peut
 * être annulée. C'est ce qui garantit qu'un parcours ne saute jamais une étape —
 * la règle est ici, dans le seul endroit où l'on coche.
 *
 * Les échéances sont recalculées EN DIRECT depuis la date de démarrage et la
 * durée saisies dans le formulaire (et non depuis `endDate`, qui n'est à jour
 * qu'après enregistrement) : changer la durée déplace immédiatement toutes les
 * dates affichées.
 */

/** Coche — « c'est fait ». */
const IconCheck = () => (
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none"
       stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 8.5l3.5 3.5L13 4.5" />
  </svg>
);

/** Flèche de retour — « revenir en arrière », plutôt qu'une croix qui dirait « supprimer ». */
const IconUndo = () => (
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none"
       stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 3.5L3 6.5l3 3" />
    <path d="M3 6.5h5.5a3.5 3.5 0 110 7H7" />
  </svg>
);

/** Horloge — « pas encore » : l'étape datée s'ouvre le jour dit. */
const IconClock = () => (
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none"
       stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="8" r="6" />
    <path d="M8 5v3.5l2.25 1.5" />
  </svg>
);

/** Œil — « voir le message tel qu'il partira ». */
const IconEye = () => (
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none"
       stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8z" />
    <circle cx="8" cy="8" r="2" />
  </svg>
);

const ACTOR_LABEL: Record<string, string> = Object.fromEntries(
  JOURNEY_ACTORS.map((a) => [a.value, a.label]),
);

const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }) : null;

/** « 02 nov. à 08:01 » — pour un e-mail parti sur un geste, l'heure dit QUAND le client l'a reçu. */
const fmtSent = (iso: string) =>
  `${new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", timeZone: "Europe/Paris" })} à ${new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}`;

/**
 * « 1h26 » / « 26 min » — compact à dessein : ce texte partage une colonne
 * étroite avec les dates, et « auto dans 1 h 26 » débordait sur les boutons.
 * Le sens complet est dans l'infobulle.
 */
const countdown = (iso: string, nowMs: number): string => {
  const mins = Math.max(0, Math.round((Date.parse(iso) - nowMs) / 60_000));
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, "0")}`;
};

const fmtFullDate = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })
    : null;

/**
 * Minuit d'aujourd'hui (UTC), lu APRÈS le montage : une date « maintenant »
 * calculée pendant le rendu est impure et diverge entre serveur et client.
 * Tant qu'elle n'est pas connue, aucune étape n'est marquée en retard.
 */
const useToday = (): number | null => {
  const [today, setToday] = useState<number | null>(null);
  useEffect(() => {
    const now = new Date();
    setToday(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  }, []);
  return today;
};

type MailView = {
  /** Position dans le tableau `emails` du formulaire — clé de l'écriture. */
  index: number;
  key: string;
  subject: string;
  audience: string;
  stepKey?: string;
  anchor?: string;
  offsetDays?: number;
  scheduledAt?: string | null;
  sendHour?: string | null;
  overridden?: boolean;
  sentAt?: string | null;
  trigger?: string;
};

type StepView = {
  index: number;
  key: string;
  label: string;
  actor?: string;
  phase?: string;
  detail?: string;
  anchor?: string;
  offsetDays?: number;
  state: string;
  doneAt?: string | null;
  autoAt?: string | null;
  autoValidate?: boolean;
};

export function JourneyStepper() {
  const { user } = useAuth();
  const { config } = useConfig();
  const adminRoute = config.routes.admin;
  const { id: docId } = useDocumentInfo();
  const { dispatchFields } = useForm();
  const saveNow = useSaveAfterDispatch();
  const today = useToday();
  // Les étapes dont TIM est l'acteur ne sont actionnables que par un admin.
  // Le serveur refuse de toute façon (guardAdminSteps) ; ici on évite de
  // proposer un bouton qui produirait une erreur.
  const isAdmin = hasAdminRole(user);

  // Horloge minute par minute : sans elle, « dans 1 h 47 » resterait figé et
  // une étape échue continuerait de s'afficher en attente.
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    setNowMs(Date.now());
    const t = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  /**
   * Lecture de l'état du formulaire. Payload aplatit les tableaux en chemins
   * (`steps.0.key`, `steps.0.state`…) : on remonte les lignes tant qu'une clé
   * existe, plutôt que de dépendre de la structure interne des `rows`.
   */
  const { steps, mails, startDate, sessionAt, reviewAt, durationWeeks, extraDays, status, clientId, isProduction } =
    useFormFields(([fields]) => {
    const collected: StepView[] = [];
    for (let i = 0; fields[`steps.${i}.key`] !== undefined; i += 1) {
      collected.push({
        index: i,
        key: String(fields[`steps.${i}.key`]?.value ?? ""),
        label: String(fields[`steps.${i}.label`]?.value ?? ""),
        actor: fields[`steps.${i}.actor`]?.value as string | undefined,
        phase: fields[`steps.${i}.phase`]?.value as string | undefined,
        detail: fields[`steps.${i}.detail`]?.value as string | undefined,
        anchor: fields[`steps.${i}.anchor`]?.value as string | undefined,
        offsetDays: fields[`steps.${i}.offsetDays`]?.value as number | undefined,
        state: String(fields[`steps.${i}.state`]?.value ?? "a-faire"),
        doneAt: fields[`steps.${i}.doneAt`]?.value as string | undefined,
        autoAt: fields[`steps.${i}.autoAt`]?.value as string | undefined,
        autoValidate: Boolean(fields[`steps.${i}.autoValidate`]?.value),
      });
    }

    const mails: MailView[] = [];
    for (let i = 0; fields[`emails.${i}.key`] !== undefined; i += 1) {
      mails.push({
        index: i,
        key: String(fields[`emails.${i}.key`]?.value ?? ""),
        subject: String(fields[`emails.${i}.subject`]?.value ?? ""),
        audience: (fields[`emails.${i}.audience`]?.value as string) ?? "client",
        stepKey: fields[`emails.${i}.stepKey`]?.value as string | undefined,
        anchor: fields[`emails.${i}.anchor`]?.value as string | undefined,
        offsetDays: fields[`emails.${i}.offsetDays`]?.value as number | undefined,
        scheduledAt: fields[`emails.${i}.scheduledAt`]?.value as string | undefined,
        sendHour: fields[`emails.${i}.sendHour`]?.value as string | undefined,
        overridden: Boolean(fields[`emails.${i}.overridden`]?.value),
        sentAt: fields[`emails.${i}.sentAt`]?.value as string | undefined,
        trigger: fields[`emails.${i}.trigger`]?.value as string | undefined,
      });
    }

    let extra = 0;
    for (let i = 0; fields[`extensions.${i}.days`] !== undefined; i += 1) {
      extra += Number(fields[`extensions.${i}.days`]?.value ?? 0);
    }

    return {
      steps: collected,
      mails,
      startDate: (fields.startDate?.value as string | undefined) ?? null,
      // Le rappel de la veille s'ancre sur le créneau : sans cette date, son
      // échéance calculée serait vide et le « rétablir » l'effacerait.
      sessionAt: (fields.sessionAt?.value as string | undefined) ?? null,
      // Le rappel du bilan s'accroche à SON créneau : sans lui, la barre
      // d'étapes afficherait le message comme non daté alors qu'il l'est.
      reviewAt: (fields.reviewAt?.value as string | undefined) ?? null,
      durationWeeks: Number(fields.durationWeeks?.value ?? 0) || null,
      extraDays: extra,
      status: (fields.status?.value as string | undefined) ?? "preparation",
      // Sert les renvois « le geste se fait sur la fiche client ».
      clientId: (fields.client?.value as number | string | undefined) ?? null,
      // Une mise en production n'a pas de date de démarrage : ses étapes
      // s'enchaînent au fil des gestes (devis, contrat, activation).
      isProduction: isProductionRun({ journeyKey: fields.journeyKey?.value as string | undefined }),
    };
  });

  const clientHref = clientId != null ? `${adminRoute}/collections/partner-clients/${clientId}` : null;

  /**
   * L'état du dossier de démarrage, lu sur la FICHE CLIENT.
   *
   * On pourrait le déduire de l'étape « Dossier de démarrage complété », qui est
   * dans le formulaire — mais elle se valide aussi à la main, et une étape
   * cochée par avance ferait dire à l'écran qu'une relance est sans objet alors
   * que le cron l'enverra. La condition d'envoi se lit à sa source.
   */
  const [onboardingStatus, setOnboardingStatus] = useState<string | null>(null);
  useEffect(() => {
    if (clientId == null) return;
    let annule = false;
    fetch(`/payload-api/partner-clients/${clientId}?depth=0&select[onboardingStatus]=true`, {
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => !annule && setOnboardingStatus((j?.onboardingStatus as string) ?? null))
      // Sans cette lecture, les relances gardent leur affichage habituel : une
      // information manquante ne doit pas se transformer en « sans objet ».
      .catch(() => undefined);
    return () => {
      annule = true;
    };
  }, [clientId]);

  /**
   * Les envois que le cron écartera, et pourquoi.
   *
   * Même table que lui (RAISON_SANS_OBJET) : « réservez votre session » face à
   * une session déjà calée ne part pas, et la barre d'étapes l'annonçait
   * pourtant comme un envoi automatique à venir.
   */
  const sansObjet = useMemo(() => {
    const facts = { sessionAt, onboardingStatus };
    const out: Record<string, string> = {};
    for (const m of mails) {
      if (m.sentAt) continue; // déjà dans la boîte du client : c'est un fait.
      const raison = raisonSansObjet(m.key, facts);
      if (raison) out[m.key] = raison;
    }
    return out;
  }, [mails, sessionAt, onboardingStatus]);

  // Envois rattachés à leur étape : par `stepKey` s'il est déclaré, sinon par
  // la date. Même règle que l'aperçu du modal de démarrage.
  const datedSteps = useMemo(
    () =>
      steps.map((s) => ({
        key: s.key,
        // `sessionAt` n'est pas optionnel ici : « Session de prise en main
        // réalisée » s'ancre dessus. Sans lui, elle n'aurait jamais d'échéance.
        due: stepDueDate(
          s,
          startDate,
          computeEndDate(startDate, durationWeeks, extraDays),
          sessionAt,
          reviewAt,
        ),
      })),
    [steps, startDate, durationWeeks, extraDays, sessionAt, reviewAt],
  );

  /**
   * Chaque envoi sur la ligne de l'étape qu'il sert.
   *
   * Les conseils d'usage ont désormais LEUR étape (« Conseil d'usage envoyé »,
   * cochée à l'envoi) : plus aucun message n'emprunte le titre d'un jalon qui
   * parle d'autre chose.
   */
  const mailsByStep = useMemo(
    () =>
      attachEmailsToSteps(
        datedSteps,
        mails.map((m) => ({ ...m, due: m.scheduledAt ?? null })),
      ),
    [datedSteps, mails],
  );

  const [preview, setPreview] = useState<string | null>(null);
  const endDate = computeEndDate(startDate, durationWeeks, extraDays);
  // Même règle que le serveur (isStepDone) : une étape en validation automatique
  // dont le délai est écoulé compte comme faite, sans réenregistrement.
  const doneCount = steps.filter((s) => isStepDone(s)).length;
  const currentIndex = steps.findIndex((s) => !isStepDone(s));
  const lastDoneIndex = currentIndex === -1 ? steps.length - 1 : currentIndex - 1;
  // Le bouton suit la première étape qui attend UNE MAIN — pas forcément la
  // courante : une étape système ou armée n'attend personne (voir journey.ts).
  // Avant le montage (`nowMs` inconnu), même convention que `isDone` : 0.
  const actionableIndex = firstActionableStep(steps, nowMs ?? 0);
  const closed = status === "gagne" || status === "perdu" || status === "annule";

  /** Coche (ou décoche) une étape, puis enregistre : un clic = un état persisté. */
  const setStep = useCallback(
    (index: number, done: boolean) => {
      const write = (path: string, value: unknown) =>
        dispatchFields({ type: "UPDATE", path, value });

      write(`steps.${index}.state`, done ? "fait" : "a-faire");
      write(`steps.${index}.doneAt`, done ? new Date().toISOString() : null);
      write(`steps.${index}.doneBy`, done ? ((user as { id?: unknown })?.id ?? null) : null);

      // Enregistrement immédiat : sans ça, cocher une étape puis quitter la
      // page la perdrait silencieusement. Décalé d'un rendu — sinon la
      // modification qu'on vient d'écrire n'est pas encore dans l'état du
      // formulaire et le document part inchangé (voir useSaveAfterDispatch).
      saveNow();
    },
    [dispatchFields, saveNow, user],
  );

  /**
   * Mise en production, étape 1 : le bouton qui envoie au client l'invitation à
   * son espace — le premier e-mail, celui qui lui demande les informations de
   * son entreprise (puis devis et contrat). Même envoi que l'onglet
   * « Signature » de la fiche (/api/admin/signing-invite) : il ouvre l'accès
   * s'il est fermé, envoie, et date la ligne sur le parcours.
   *
   * La ligne est aussi datée DANS le formulaire, puis enregistrée : sans ça, un
   * « Sauvegarder » juste après réécrirait la ligne sans son heure d'envoi.
   */
  const [invite, setInvite] = useState<{ state: "idle" | "sending" | "sent" | "error"; message?: string }>({ state: "idle" });
  const sendInvitation = useCallback(
    async (mailIndex: number) => {
      if (clientId == null) return;
      setInvite({ state: "sending" });
      try {
        const res = await fetch("/api/admin/signing-invite", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clientId }),
        });
        const body = (await res.json().catch(() => ({}))) as { email?: string; message?: string };
        if (!res.ok) {
          setInvite({ state: "error", message: body.message ?? "L'invitation n'est pas partie. Réessayez dans un instant." });
          return;
        }
        dispatchFields({ type: "UPDATE", path: `emails.${mailIndex}.sentAt`, value: new Date().toISOString() });
        saveNow();
        setInvite({ state: "sent", message: body.email ? `Invitation envoyée à ${body.email}.` : "Invitation envoyée." });
      } catch {
        setInvite({ state: "error", message: "L'invitation n'est pas partie. Réessayez dans un instant." });
      }
    },
    [clientId, dispatchFields, saveNow],
  );

  /**
   * Change la date d'un envoi. Fixer une date la détache du calendrier : sans
   * ça, la reprise en main ne survivrait pas au premier changement de durée.
   */
  const setMailDate = useCallback(
    (index: number, at: string | null, overridden: boolean) => {
      dispatchFields({ type: "UPDATE", path: `emails.${index}.scheduledAt`, value: at });
      dispatchFields({ type: "UPDATE", path: `emails.${index}.overridden`, value: overridden });
      saveNow();
    },
    [dispatchFields, saveNow],
  );

  /**
   * « Mettre fin au parcours » (02/12/2026) : un client qui ne donne pas suite
   * laissait son parcours « Test en cours » à vie, dans la liste et sur
   * l'accueil. Le statut se pose à la main (perdu / annulé, jamais recalculé) ;
   * les étapes, les e-mails partis et l'historique restent. Les envois pas
   * encore partis s'arrêtent : un parcours clos n'envoie plus rien.
   */
  const [ending, setEnding] = useState<"perdu" | "annule" | null>(null);
  const endRun = useCallback(() => {
    if (!ending) return;
    dispatchFields({ type: "UPDATE", path: "status", value: ending });
    saveNow();
    setEnding(null);
  }, [dispatchFields, ending, saveNow]);

  if (steps.length === 0) {
    return (
      <div className="jr-stepper jr-stepper--empty">
        <p>
          Choisissez un client et un parcours, puis <strong>enregistrez</strong> : les étapes seront
          copiées ici depuis le modèle.
        </p>
      </div>
    );
  }

  const statusMeta = runStatusMeta(status);

  return (
    <div className="jr-stepper">
      <header className="jr-stepper__head">
        <div className="jr-stepper__title">
          {statusMeta && (
            <span
              className="tim-status-pill"
              style={{ background: statusMeta.bg, color: statusMeta.color }}
            >
              {statusMeta.label}
            </span>
          )}
          {!isProduction && (
            <span className="jr-stepper__dates">
              {startDate ? (
                <>
                  {fmtFullDate(startDate)} → {fmtFullDate(endDate)}
                </>
              ) : (
                <em>Date de démarrage à définir (un lundi)</em>
              )}
            </span>
          )}
        </div>
        {!closed && (
          <button type="button" className="jr-stepper__end" onClick={() => setEnding(ending ? null : "perdu")} aria-expanded={ending != null}>
            ⏹ Mettre fin au parcours
          </button>
        )}
        <div className="jr-stepper__progress">
          <div className="jr-stepper__bar">
            <span style={{ width: `${Math.round((doneCount / steps.length) * 100)}%` }} />
          </div>
          <span className="jr-stepper__count">
            {doneCount}/{steps.length} étapes
          </span>
        </div>
      </header>

      {ending && (
        <div className="jr-end" role="group" aria-label="Mettre fin au parcours">
          <p className="jr-end__lead">
            Le parcours sort de la liste et de l&apos;accueil, ses rendez-vous à venir de l&apos;agenda. Ses étapes, ses e-mails partis et
            l&apos;historique de la fiche restent ; les envois pas encore partis s&apos;arrêtent. Un rendez-vous déjà réservé reste dans
            l&apos;agenda Google : annulez-le si le client ne vient plus.
          </p>
          {(
            [
              ["perdu", "Perdu", "Le client n'a pas donné suite."],
              ["annule", "Annulé", "Arrêté de notre côté, ou à reprendre plus tard."],
            ] as const
          ).map(([value, label, hint]) => (
            <label key={value} className="jr-end__choice">
              <input type="radio" name="jr-end" checked={ending === value} onChange={() => setEnding(value)} />
              <span>
                <strong>{label}</strong> — {hint}
              </span>
            </label>
          ))}
          <p className="jr-end__note">
            La fiche de l&apos;opportunité ne change que si elle est encore « En phase de test » : elle passe alors en{" "}
            {ending === "perdu" ? "« Archivée »" : "« En attente d'engagement »"}.
          </p>
          <div className="jr-end__actions">
            <button type="button" className="jr-end__btn" onClick={() => setEnding(null)}>
              Annuler
            </button>
            <button type="button" className="jr-end__btn jr-end__btn--danger" onClick={endRun}>
              Mettre fin
            </button>
          </div>
        </div>
      )}

      {JOURNEY_PHASES.map((phase) => {
        const rows = steps.filter((s) => s.phase === phase.value);
        if (rows.length === 0) return null;

        return (
          <section key={phase.value} className="jr-phase">
            <h4 className="jr-phase__title">{phase.label}</h4>
            <ol className="jr-phase__list">
              {rows.map((step) => {
                const isDone = isStepDone(step, nowMs ?? 0);
                const pending = nowMs != null && isStepPending(step, nowMs);
                const isCurrent = step.index === currentIndex;
                // Une étape constatée par le système ne se coche pas à la main :
                // le clic ne ferait pas le geste attendu (créer l'accès, générer
                // les identifiants…), il se contenterait de le déclarer fait.
                const system = step.key ? SYSTEM_STEPS[step.key] : undefined;
                const canUndo = isDone && step.index === lastDoneIndex && !system;
                const locked = isAdminStep(step) && !isAdmin;
                const due = stepDueDate(step, startDate, endDate, sessionAt);
                /**
                 * Automatisme posé par l'ÉCHÉANCE, et non par un fait constaté.
                 *
                 * « Accès distribués aux utilisateurs » s'acquiert d'elle-même
                 * le lendemain de son échéance, parce que personne ne peut
                 * constater ce geste à la place du client. L'annuler n'a pas de
                 * sens — et le serveur la réarme d'ailleurs à l'enregistrement
                 * suivant : le bouton ↩ remettait l'étape « à faire » pour la
                 * voir repasser « auto » dans la seconde. Constaté le 11/09/2026.
                 * Quand l'automatisme vient d'un fait (un accès transmis, fenêtre
                 * de 2 h), l'annulation garde tout son sens.
                 */
                const selfAt = selfValidationDate(step, startDate, endDate, sessionAt);
                const armedByDeadline =
                  pending &&
                  selfAt != null &&
                  step.autoAt != null &&
                  Date.parse(step.autoAt) === Date.parse(selfAt);
                // Un message qui part tout seul n'est jamais « en retard » : le
                // retard signale une ACTION qui attend quelqu'un, pas un envoi
                // programmé. Le rouge sur « Conseil d'usage envoyé » faisait
                // chercher un geste là où il n'y en a pas.
                const late =
                  !isDone && due != null && today != null && Date.parse(due) < today && !STEPS_DONE_ON_SEND.has(step.key ?? "");

                const stepMails = step.key ? (mailsByStep.get(step.key) ?? []) : [];
                // Une étape datée ne se coche pas avant son jour (voir
                // NOT_BEFORE_DUE) : à la place du bouton, la date d'ouverture.
                const opensOn =
                  nowMs != null && !isDone
                    ? tooEarlyToValidate(step, { startDate, endDate, sessionAt, reviewAt }, nowMs)
                    : null;

                return (
                  <li
                    key={step.key || step.index}
                    className={[
                      "jr-step",
                      isDone && "jr-step--done",
                      pending && "jr-step--pending",
                      isCurrent && "jr-step--current",
                      !isDone && !isCurrent && "jr-step--todo",
                      late && "jr-step--late",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className="jr-step__mark">{isDone ? "✔" : step.index + 1}</span>

                    <span className="jr-step__main">
                      {/* Le détail n'est visible qu'au survol pour les étapes
                          repliées : l'infobulle évite d'avoir à cliquer partout
                          pour savoir à quoi une ligne correspond. */}
                      <Tooltip
                        className="jr-step__label"
                        content={stepTooltip({ ...step, due })}
                      >
                        {step.label}
                      </Tooltip>
                      {step.detail && <span className="jr-step__detail">{step.detail}</span>}

                      {/* Étape constatée, fait pas encore constaté : au lieu
                          d'un bouton qui mentirait, le RENVOI vers le geste qui
                          la coche. Il vit DANS la ligne et non dans la colonne
                          des boutons, calibrée pour deux icônes : « Ouvrir
                          l'accès → » y débordait par-dessus l'échéance. */}
                      {/* Affiché sur TOUTE étape constatée non acquise, et plus
                          seulement sur l'étape en cours : quand le parcours
                          bloque plus haut, on doit quand même pouvoir voir ce
                          qu'attend une étape plus bas — et aller le faire. */}
                      {!closed && !pending && !isDone && system && (
                        <Tooltip
                          className="jr-step__todo"
                          interactive
                          content={[
                            `Se coche ${system.trigger}`,
                            system.action?.hint ??
                              system.wait ??
                              "Rien à valider ici : le système constate cette étape lui-même.",
                            ...(system.wait && system.action
                              ? [`En attente : ${system.wait.toLowerCase()}.`]
                              : []),
                          ]}
                        >
                          {system.action && !locked ? (
                            system.action.on === "client" && clientHref ? (
                              <a className="jr-step__todo-link" href={clientHref}>
                                {system.action.label} →
                              </a>
                            ) : (
                              <span className="jr-step__todo-tag">{system.action.label}</span>
                            )
                          ) : (
                            <span className="jr-step__todo-tag jr-step__todo-tag--wait">
                              {system.wait ? `En attente : ${system.wait}` : "Validation automatique"}
                            </span>
                          )}
                        </Tooltip>
                      )}
                      {/* Le premier e-mail de la mise en production, en un clic : tant que
                          l'invitation n'est pas partie, c'est le geste qui fait avancer l'étape 1. */}
                      {(() => {
                        const line = step.key === "entreprise" ? mails.find((m) => m.key === "invitation-signature") : undefined;
                        if (!line || line.sentAt || closed || isDone || clientId == null) return null;
                        return (
                          <span className="jr-step__invite">
                            <button
                              type="button"
                              className="jr-step__invite-btn"
                              disabled={invite.state === "sending"}
                              onClick={() => sendInvitation(line.index)}
                              title="Ouvre l'accès du client à son espace et lui envoie l'invitation : il y renseigne son entreprise, puis signe devis et contrat."
                            >
                              {invite.state === "sending" ? "Envoi…" : "Envoyer l'invitation au client"}
                            </button>
                            {invite.state === "error" && <span className="jr-step__invite-msg jr-step__invite-msg--error">{invite.message}</span>}
                          </span>
                        );
                      })()}
                      {step.key === "entreprise" && invite.state === "sent" && <span className="jr-step__invite-msg">✓ {invite.message}</span>}
                    </span>

                    <span className="jr-step__who">
                      {step.actor && (
                        <Tooltip
                          className={`jr-step__actor jr-step__actor--${step.actor}`}
                          content={stepTooltip({ ...step, due })}
                        >
                          {ACTOR_LABEL[step.actor] ?? step.actor}
                        </Tooltip>
                      )}
                      {locked && !isDone && (
                        <Tooltip
                          className="jr-step__locked"
                          content={[
                            "Réservé à l'équipe TIM",
                            "Cette étape engage TIM vis-à-vis du client : seul un admin peut la valider.",
                          ]}
                        >
                          réservé
                        </Tooltip>
                      )}
                    </span>

                    <span className="jr-step__when">
                      {pending && step.autoAt && nowMs != null ? (
                        <Tooltip
                          className="jr-step__auto"
                          content={
                            armedByDeadline
                              ? [
                                  "Validation automatique à l'échéance",
                                  `S'acquiert d'elle-même le ${fmtFullDate(step.autoAt)}, ou plus tôt ${SYSTEM_STEPS[step.key]?.trigger?.split(", ou ")[0] ?? "dès que le fait est constaté"}.`,
                                  "Pas d'annulation : personne ne peut constater ce geste à la place du client. Vous pouvez l'acter tout de suite si vous le savez fait.",
                                ]
                              : [
                                  "Validation automatique",
                                  `Déclenchée ${SYSTEM_STEPS[step.key]?.trigger ?? "par le système"}.`,
                                  "Annulable jusqu'à l'échéance ; ensuite l'étape est acquise.",
                                ]
                          }
                        >
                          auto {countdown(step.autoAt, nowMs)}
                        </Tooltip>
                      ) : isDone ? (
                        fmtDate(step.doneAt)
                      ) : due ? (
                        // Le retard est signalé par la COULEUR (jr-step--late) :
                        // répéter « en retard » doublait la largeur de la colonne
                        // pour une information déjà lisible d'un coup d'œil.
                        fmtDate(due)
                      ) : step.anchor === "session" && !sessionAt ? (
                        // Ancrée sur le créneau, qui n'est pas encore réservé :
                        // une colonne vide se lit « on a oublié la date » alors
                        // que la date n'existe pas encore. On dit ce qui manque,
                        // et à qui le demander.
                        <Tooltip
                          className="jr-step__await"
                          content={[
                            "Pas encore de date",
                            "Cette étape suit le créneau de prise en main. Il se réserve depuis l'espace client, ou se saisit dans l'onglet « Session de prise en main ».",
                          ]}
                        >
                          créneau à réserver
                        </Tooltip>
                      ) : null}
                    </span>

                    <span className="jr-step__action">
                      {/* Pendant la fenêtre : on peut acter tout de suite, ou
                          renoncer. Passé le délai, l'étape rejoint les autres.
                          Renoncer n'est proposé que si le geste est REFAISABLE —
                          sinon l'étape resterait à faire sans moyen de la faire. */}
                      {!closed && !locked && pending && (
                        <>
                          {(!system || system.action) && !armedByDeadline && (
                            <Tooltip
                              interactive
                              content={[
                                "Annuler la validation automatique",
                                "L'étape repasse « à faire » et ne se cochera pas toute seule.",
                              ]}
                            >
                              <button
                                type="button"
                                aria-label="Annuler la validation automatique"
                                className="jr-icon-btn jr-icon-btn--undo"
                                onClick={() => setStep(step.index, false)}
                              >
                                <IconUndo />
                              </button>
                            </Tooltip>
                          )}
                          {/* « Acter tout de suite » n'a pas de sens avant le jour
                              d'une étape datée : une session ne s'est pas tenue
                              avant son créneau. */}
                          {!opensOn && (
                            <Tooltip
                              interactive
                              content={["Valider maintenant", "Sans attendre la fin du délai."]}
                            >
                              <button
                                type="button"
                                aria-label="Valider maintenant"
                                className="jr-icon-btn jr-icon-btn--ok"
                                onClick={() => setStep(step.index, true)}
                              >
                                <IconCheck />
                              </button>
                            </Tooltip>
                          )}
                        </>
                      )}

                      {/* Étape humaine : le clic EST la déclaration. Le libellé
                          dit laquelle — « je l'ai fait » n'a pas le même sens
                          que « le client me l'a confirmé ». */}
                      {!closed && !locked && !pending && !system && step.index === actionableIndex && opensOn && (
                        <Tooltip
                          content={[
                            `S'ouvre le ${fmtDate(opensOn)}`,
                            "Cette étape se constate le jour dit, pas avant.",
                          ]}
                        >
                          <span className="jr-step__opens" aria-label={`S'ouvre le ${fmtDate(opensOn)}`}>
                            <IconClock />
                          </span>
                        </Tooltip>
                      )}
                      {!closed && !locked && !pending && !system && step.index === actionableIndex && !opensOn && (
                        <Tooltip
                          interactive
                          content={[
                            step.actor === "client"
                              ? "Confirmer que le client l'a fait"
                              : "Déclarer cette étape faite",
                            step.actor === "client"
                              ? "Vous constatez ce que le client vous a dit ; rien ne lui est envoyé."
                              : "Enregistrée immédiatement.",
                            ...(step.key && STEP_VALIDATION_EFFECT[step.key]
                              ? [STEP_VALIDATION_EFFECT[step.key]]
                              : []),
                          ]}
                        >
                          <button
                            type="button"
                            aria-label={
                              step.actor === "client"
                                ? "Confirmer que le client l'a fait"
                                : "Déclarer cette étape faite"
                            }
                            className="jr-icon-btn jr-icon-btn--ok"
                            onClick={() => setStep(step.index, true)}
                          >
                            <IconCheck />
                          </button>
                        </Tooltip>
                      )}
                      {!closed && !locked && !pending && canUndo && (
                        <Tooltip
                          interactive
                          content={[
                            "Annuler cette validation",
                            "Seule la dernière étape validée peut être annulée.",
                          ]}
                        >
                          <button
                            type="button"
                            aria-label="Annuler cette validation"
                            className="jr-icon-btn jr-icon-btn--undo"
                            onClick={() => setStep(step.index, false)}
                          >
                            <IconUndo />
                          </button>
                        </Tooltip>
                      )}
                    </span>

                    {/* Les e-mails de l'étape, UN PAR LIGNE, sous elle.

                        Ils étaient des enveloppes alignées à droite, sans texte :
                        on voyait qu'une étape « avait trois e-mails », pas
                        lesquels, ni pourquoi deux d'entre eux — l'invitation et
                        sa relance — servaient la même chose. Chaque ligne dit
                        désormais sa NATURE, son objet, sa condition, son moment
                        et son destinataire ; la date se règle au même endroit
                        que celles des étapes, dans la même colonne. */}
                    {stepMails.length > 0 && (
                      <ul className="jr-step__mailrows" aria-label={`E-mails liés à « ${step.label} »`}>
                        {stepMails.map((m) => {
                          const dated = Boolean(m.anchor && m.anchor !== "aucun");
                          const moot = sansObjet[m.key];
                          const condition = CONDITION_LABEL[m.key];
                          const moment = emailScheduleLabel(m);
                          // Date que le calendrier produirait sans dérogation :
                          // c'est la cible du « rétablir », heure comprise.
                          const computedAt = dated
                            ? (computeEmailSchedule(
                                [{ ...m, overridden: false }],
                                startDate,
                                endDate,
                                sessionAt,
                                reviewAt,
                              )[0]?.scheduledAt ?? null)
                            : null;
                          const audience = m.audience ?? "client";

                          return (
                            <li
                              // Une relance peut partir deux fois : la position la distingue.
                              key={`${m.key}-${m.index}`}
                              className={[
                                "jr-mailrow",
                                m.sentAt && "jr-mailrow--sent",
                                moot && "jr-mailrow--moot",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              <span className={`jr-mailrow__icon jr-mailrow__icon--${audience}`} aria-hidden>
                                ✉
                              </span>

                              <span className="jr-mailrow__main">
                                <span className="jr-mailrow__head">
                                  <span className="jr-mailrow__kind">{emailKind(m.key)}</span>
                                  <button
                                    type="button"
                                    className="jr-mailrow__subject"
                                    title="Voir le message exact qui part"
                                    onClick={() => setPreview(m.key)}
                                  >
                                    « {m.subject} »
                                  </button>
                                </span>
                                <span className="jr-mailrow__meta">
                                  {moot
                                    ? `Ne partira pas : ${moot}.`
                                    : [condition, moment].filter(Boolean).join(" · ")}
                                </span>
                              </span>

                              <span className="jr-step__who">
                                <Tooltip
                                  className={`jr-step__actor jr-step__actor--${audience}`}
                                  content={[
                                    `Destinataire : ${AUDIENCE_LABEL[audience] ?? audience}`,
                                    ...(m.trigger ? [m.trigger] : []),
                                  ]}
                                >
                                  → {AUDIENCE_LABEL[audience] ?? audience}
                                </Tooltip>
                              </span>

                              <span className="jr-step__when">
                                {dated ? (
                                  <MailDateEditor
                                    subject={m.subject}
                                    scheduledAt={m.scheduledAt}
                                    overridden={m.overridden}
                                    sentAt={m.sentAt}
                                    sansObjet={moot}
                                    readOnly={closed}
                                    computedAt={computedAt}
                                    onChange={(at, ov) => setMailDate(m.index, at, ov)}
                                  />
                                ) : m.sentAt ? (
                                  <span className="jr-maildate jr-maildate--sent">envoyé le {fmtSent(m.sentAt)}</span>
                                ) : (
                                  // Pas de date à régler : c'est un FAIT qui le
                                  // déclenche. Une colonne vide se lirait
                                  // « date oubliée ».
                                  <Tooltip
                                    className="jr-mailrow__event"
                                    content={["Déclenché par un événement", m.trigger ?? "Sans date."]}
                                  >
                                    sur événement
                                  </Tooltip>
                                )}
                              </span>

                              <span className="jr-step__action">
                                <Tooltip content={["Voir le message", "Tel qu'il partira, avec les données du client."]}>
                                  <button
                                    type="button"
                                    aria-label={`Voir l'e-mail « ${m.subject} »`}
                                    className="jr-icon-btn jr-icon-btn--undo"
                                    onClick={() => setPreview(m.key)}
                                  >
                                    <IconEye />
                                  </button>
                                </Tooltip>
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}

      {preview && docId && (
        <EmailPreview runId={docId} emailKey={preview} onClose={() => setPreview(null)} />
      )}

      <p className="jr-stepper__note">
        Les étapes se valident dans l'ordre : seule l'étape en cours est actionnable, et seule la
        dernière validée peut être annulée. On ne coche QUE ce qu'on a fait soi-même — les étapes
        que le logiciel constate (accès ouvert, identifiants créés, dossier transmis, signature
        enregistrée) n'ont pas de bouton : elles renvoient vers le geste qui les coche, puis se
        valident seules après 2 h, le temps de revenir en arrière si besoin.
      </p>
    </div>
  );
}
