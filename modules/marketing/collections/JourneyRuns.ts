import type {
  CollectionAfterChangeHook,
  CollectionBeforeChangeHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
  PayloadRequest,
} from "payload";

import { adminOnlyField, hasAdminRole, isAdmin, isPartnerMetier, metierOwnedAccess, partnerIdOf } from "@/core/access";
import { afterResponse } from "@/core/lib/after-response";
import { enforcePartnerField } from "@/core/hooks/enforcePartner";
import { armAutoStep } from "@/modules/marketing/lib/auto-steps";
import { sendJourneyEmailForClient } from "@/modules/marketing/lib/send";
import {
  notifyAdminsContractNeeded,
  notifyProductionStep,
  type ProductionMilestone,
  notifyAdminsQuoteNeeded,
  notifyAdminsTestRequested,
} from "@/modules/marketing/lib/notify";
import { sessionSyncPatch, syncSessionEvent } from "@/modules/marketing/lib/session-calendar";
import { JOURNEY_SYSTEM_WRITE, withSystemWrite } from "@/modules/marketing/lib/system-write";
import { signingSteps } from "@/modules/partner/lib/signing";
import {
  DEFAULT_DURATION_WEEKS,
  compressLeadOffsets,
  restoreOffsets,
  JOURNEY_ACTORS,
  JOURNEY_ANCHORS,
  JOURNEY_PHASES,
  PHASE_DE_TEST_KEY,
  RUN_DECISIONS,
  RUN_STATUS_OPTIONS,
  SESSION_MODES,
  STEP_STATES,
  SYSTEM_STEPS,
  AUTO_VALIDATE_DELAY_HOURS,
  NEVER_AUTO_VALIDATE,
  canAutoValidate,
  clientStatusForRun,
  deriveRunStatus,
  PRODUCTION_KEY,
  RETIRED_EMAIL_KEYS,
  isDeadlineArming,
  selfValidationAllowed,
  selfValidationDate,
  stepDoneBySending,
  tooEarlyToValidate,
  mergeRunSteps,
  computeEmailSchedule,
  computeEndDate,
  isAdminStep,
  isMonday,
  isSessionNotAfterStart,
  isStepDone,
  totalExtensionDays,
} from "@/modules/marketing/lib/journey";
import { syncJourneyTasks } from "@/modules/marketing/lib/journey-tasks";
import { markSigningStarted } from "@/modules/marketing/lib/production";
import { awaitingCountersign, contractStartOf } from "@/modules/partner/lib/contract-lifecycle";

/**
 * Phase de test — l'INSTANCE d'un parcours marketing pour UN client.
 *
 * Le modèle (`marketing-journeys`) décrit les étapes ; ce document en garde une
 * COPIE au démarrage (`steps`) et suit leur avancement. La copie est
 * délibérée : modifier le modèle plus tard ne doit pas réécrire l'historique
 * des phases déjà lancées.
 *
 * Le statut du parcours est DÉRIVÉ des étapes (voir computeState) : impossible
 * d'avoir un parcours « gagné » dont la mise en production n'est pas cochée.
 * Seuls « perdu » et « annulé » se posent à la main — ce sont des décisions,
 * pas des conséquences.
 */

type RunStep = {
  key?: string;
  label?: string;
  actor?: string;
  state?: string;
  doneAt?: string | null;
  /** Échéance de la validation automatique — lue et avancée par `armAutoSteps`. */
  autoAt?: string | null;
  [k: string]: unknown;
};

type RunEmail = {
  key?: string;
  subject?: string;
  anchor?: string;
  offsetDays?: number;
  scheduledAt?: string | null;
  overridden?: boolean;
  [k: string]: unknown;
};

type JourneyDoc = {
  id?: number | string;
  key?: string;
  title?: string;
  defaultDurationWeeks?: number;
  mondayOnly?: boolean;
  steps?: RunStep[];
  emails?: RunEmail[];
};

/** Id brut d'un champ relation (id ou objet peuplé). */
const idOf = (ref: unknown): number | string | null => {
  if (ref == null) return null;
  if (typeof ref === "object") return ((ref as { id?: number | string }).id ?? null) as number | string | null;
  return ref as number | string;
};

/**
 * Lecture directe via `payload.db` (et non `payload.find`) : même raison que
 * dans PartnerClients — passer par l'API peuplerait des relations et pourrait
 * relancer des hooks en cascade. Ici on ne veut qu'une ligne brute.
 */
async function findOne<T>(req: unknown, collection: string, id: number | string): Promise<T | null> {
  const db = (req as { payload?: { db?: { findOne?: (a: unknown) => Promise<unknown> } } })?.payload?.db;
  if (!db?.findOne) return null;
  try {
    return (await db.findOne({ collection, where: { id: { equals: id } }, req })) as T | null;
  } catch {
    return null;
  }
}

/**
 * Un client ne peut avoir qu'UNE phase de test ouverte à la fois : deux
 * parcours vivants sur la même fiche donneraient deux calendriers, deux séries
 * d'e-mails et un statut client incohérent. Les parcours CLOS ne gênent pas
 * (un client peut retester plus tard).
 */
const oneOpenRunPerClient: CollectionBeforeValidateHook = async ({ data, req, operation, originalDoc }) => {
  if (operation !== "create") return data;
  const clientId = idOf(data?.client);
  if (clientId == null) return data;
  const existing = await req.payload.find({
    collection: "journey-runs",
    where: {
      client: { equals: clientId },
      status: { not_in: ["gagne", "perdu", "annule"] },
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });
  const other = existing.docs.find((d) => String(d.id) !== String(originalDoc?.id ?? ""));
  if (other) {
    throw new Error(
      "Ce client a déjà un parcours en cours (phase de test ou mise en production). Clôturez-le (gagné, perdu ou annulé) avant d'en lancer un nouveau.",
    );
  }
  return data;
};

/**
 * Le partenaire d'un parcours est TOUJOURS celui du client : le saisir à part
 * ouvrirait la porte à une incohérence (parcours rattaché au partenaire A pour
 * un client du partenaire B). On le déduit, on ne le demande pas.
 */
const derivePartnerFromClient: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const clientId = idOf(data?.client ?? originalDoc?.client);
  if (clientId == null) return data;
  const client = await findOne<{ partner?: unknown }>(req, "partner-clients", clientId);
  const partnerId = idOf(client?.partner);
  if (partnerId != null) return { ...data, partner: partnerId };
  return data;
};

/**
 * À la création : copie des étapes du modèle dans le parcours, à l'état
 * « à faire ». La durée par défaut du modèle sert de valeur initiale.
 *
 * Ensuite, à chaque enregistrement : COMPLÈTE les envois que le modèle a gagnés
 * depuis. Sans ça, un message ajouté au modèle aujourd'hui n'existerait que pour
 * les tests lancés demain.
 */
const snapshotSteps: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const currentSteps = (data?.steps ?? originalDoc?.steps ?? []) as RunStep[];
  const currentEmails = (data?.emails ?? originalDoc?.emails ?? []) as RunEmail[];
  const hasSteps = Boolean(currentSteps.length);
  const hasEmails = Boolean(currentEmails.length);

  const journeyId = idOf(data?.journey ?? originalDoc?.journey);
  if (journeyId == null) return data;
  const journey = await findOne<JourneyDoc>(req, "marketing-journeys", journeyId);
  if (!journey?.steps?.length) return data;

  const steps = journey.steps.map((s) => ({
    key: s.key,
    label: s.label,
    actor: s.actor,
    phase: s.phase,
    detail: s.detail,
    anchor: s.anchor,
    offsetDays: s.offsetDays,
    autoValidate: s.autoValidate,
    state: "a-faire",
  }));

  // Les envois sont copiés eux aussi : leur date devient propre à CE parcours,
  // donc ajustable sans toucher au modèle ni aux autres clients.
  const emails = (journey.emails ?? []).map((e) => ({
    key: e.key,
    subject: e.subject,
    audience: e.audience,
    anchor: e.anchor,
    offsetDays: e.offsetDays,
    trigger: e.trigger,
    stepKey: e.stepKey,
    detail: e.detail,
    sendHour: e.sendHour,
    overridden: false,
  }));

  // Envois AJOUTÉS au modèle après le lancement de ce parcours-ci : sans ce
  // rattrapage, une relance créée aujourd'hui ne partirait que pour les tests
  // démarrés demain — c'est-à-dire jamais pour ceux qui en ont besoin
  // maintenant. Les lignes en place ne sont pas touchées : leur date a pu être
  // reprise à la main, et leur `sentAt` est la mémoire de ce qui est parti.
  const known = new Set(currentEmails.map((e) => e.key));
  const missing = emails.filter((e) => !known.has(e.key as string));
  // Envois retirés du modèle (sortie de test passée en mise en production) :
  // ôtés du parcours s'ils ne sont pas partis. Partis, ils restent la mémoire
  // de ce qui a été envoyé.
  const retired = currentEmails.some((e) => e.key && RETIRED_EMAIL_KEYS.has(e.key) && !e.sentAt);

  /**
   * Rattachement d'un envoi à son étape, complété s'il MANQUE.
   *
   * Un envoi sans `stepKey` se range sous « la dernière étape dont l'échéance
   * précède la sienne » : sa ligne change donc dès qu'on déplace sa date. La
   * relance dossier de SOCOM a ainsi migré sous « Session de prise en main
   * réalisée » le 01/09/2026, simplement parce qu'on l'avait avancée.
   *
   * ALIGNÉ sur le modèle, pas seulement complété quand il manque : ce champ est
   * en lecture seule dans l'admin, il n'y a donc aucun choix manuel à préserver.
   * « Vos accès TIM sont prêts » a changé d'étape (le provisionnement est le
   * travail de TIM ; ce message demande au client de distribuer) — un parcours
   * qui garde l'ancienne valeur affiche le message sous le mauvais titre, ce
   * qu'on vient précisément de corriger.
   */
  const modelStepKeys = new Map(
    (journey.emails ?? [])
      .filter((e) => e.key && e.stepKey)
      .map((e) => [e.key as string, e.stepKey as string]),
  );
  const attached = currentEmails.map((e) =>
    e.key && modelStepKeys.has(e.key) && e.stepKey !== modelStepKeys.get(e.key)
      ? { ...e, stepKey: modelStepKeys.get(e.key) }
      : e,
  );
  const attachedChanged = attached.some((e, i) => e !== currentEmails[i]);

  // Étapes ajoutées, retirées ou re-documentées depuis le lancement de CE
  // parcours : la règle vit dans journey.ts, où elle est vérifiable.
  const mergedSteps = mergeRunSteps(steps, currentSteps);

  /**
   * Démarrage plus proche que le délai de préparation : on RESSERRE les étapes
   * et les envois d'avant-test au lieu de les dater dans le passé.
   *
   * Appliqué ici, au plus près de l'écriture : quelle que soit la porte — modal
   * de démarrage, API, correction d'une date à la main — un parcours ne peut pas
   * porter d'échéances déjà dépassées. La règle elle-même vit dans journey.ts,
   * où elle est pure et testée.
   *
   * Deux pièges que ce bloc évite :
   *
   *  1. Un parcours DÉJÀ LANCÉ dont on repousse la date. Sans réécriture, ses
   *     étapes gardaient un calendrier resserré alors qu'il y a de nouveau du
   *     temps devant. On repart donc TOUJOURS des décalages du MODÈLE, jamais
   *     de ceux déjà stockés — sinon un resserrement s'appliquerait sur un autre,
   *     et le calendrier se refermerait un peu plus à chaque changement de date.
   *
   *  2. Les étapes ne sont réécrites QUE si le modèle a bougé ou si la date a
   *     changé. Un simple « Enregistrer » ne doit pas retoucher un calendrier
   *     que quelqu'un a ajusté à la main.
   */
  const start = (data?.startDate ?? null) as string | null;
  const startChanged = Boolean(start) && start !== ((originalDoc?.startDate ?? null) as string | null);

  /**
   * Décalages d'origine, par clé — DEUX tables, et pas une.
   *
   * Une étape et un envoi peuvent porter la même clé : « prise-en-main » est
   * l'étape « Session de prise en main réalisée » (jour du démarrage) autant
   * que l'e-mail qui l'annonce (sept jours avant). Une table commune donnait
   * l'un pour l'autre.
   */
  const byKey = (items: unknown[]) => {
    const out = new Map<string, unknown>();
    for (const item of items) {
      const k = (item as { key?: string }).key;
      if (k) out.set(k, (item as { offsetDays?: unknown }).offsetDays);
    }
    return out;
  };
  const stepOffsets = byKey(journey.steps ?? []);
  const mailOffsets = byKey(journey.emails ?? []);

  const fit = <T extends { key?: unknown; anchor?: unknown; offsetDays?: unknown; [k: string]: unknown }>(
    items: T[],
    offsets: Map<string, unknown>,
  ): T[] => {
    if (!startChanged || !start) return items;
    return compressLeadOffsets(restoreOffsets(items, offsets), start);
  };

  // Réécriture nécessaire ? Modèle enrichi, ou date de démarrage déplacée.
  const stepsChanged = !hasSteps || Boolean(mergedSteps) || startChanged;
  const emailsChanged = !hasEmails || missing.length > 0 || startChanged || attachedChanged || retired;
  // Cast : les trois sources décrivent la même forme, elles ne diffèrent que
  // sur la nullabilité de `key` (`string | null` côté fusion, `string` côté
  // modèle). Les unir sans cela ferait échouer l'inférence sur le premier membre.
  const outSteps = (hasSteps ? (mergedSteps ?? currentSteps) : steps) as RunStep[];
  const outEmails = (
    hasEmails ? (missing.length ? [...attached, ...missing] : attached) : emails
  ).filter((e) => !(e.key && RETIRED_EMAIL_KEYS.has(e.key as string) && !(e as RunEmail).sentAt)) as RunEmail[];

  return {
    ...data,
    // Le modèle du parcours, recopié : c'est lui qui dit quelle règle de statut
    // s'applique, et quels onglets ont un sens (voir isTestRun).
    ...(journey.key && journey.key !== originalDoc?.journeyKey ? { journeyKey: journey.key } : {}),
    ...(stepsChanged ? { steps: fit(outSteps, stepOffsets) } : {}),
    ...(emailsChanged ? { emails: fit(outEmails, mailOffsets) } : {}),
    durationWeeks: data?.durationWeeks ?? originalDoc?.durationWeeks ?? journey.defaultDurationWeeks ?? DEFAULT_DURATION_WEEKS,
  };
};

/**
 * Rattrape les étapes dont le FAIT est déjà vrai mais qui n'ont jamais été
 * armées.
 *
 * Une étape « constatée » s'arme au moment où le fait se produit — un accès
 * ouvert, un dossier transmis, des mots de passe générés. Si ce câblage n'existe
 * pas encore, ou change, ou tombe en panne une fois, l'étape reste « à faire »
 * pour toujours : elle n'a pas de bouton, et le fait ne se reproduira pas. Le
 * parcours est alors bloqué sans que personne ne puisse le débloquer.
 *
 * Ce hook relit donc la réalité à CHAQUE enregistrement du parcours et arme ce
 * qui doit l'être. Un simple « Sauvegarder » suffit à remettre un parcours
 * d'aplomb, quelle que soit la raison du décrochage.
 *
 * Il n'écrit jamais rien lui-même : il alimente le canal `autoSteps`, que le
 * hook suivant consomme — donc aucune écriture supplémentaire, aucune boucle.
 */
const reconcileFacts: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const steps = (data?.steps ?? originalDoc?.steps ?? []) as RunStep[];
  if (!steps.length) return data;

  // Rien à rattraper si toutes les étapes constatées sont déjà acquises.
  const pending = steps.filter(
    (s) => s.key && SYSTEM_STEPS[s.key] && (s.state ?? "a-faire") === "a-faire",
  );
  if (!pending.length) return data;

  const clientId = idOf(data?.client ?? originalDoc?.client);
  if (clientId == null) return data;

  const [client, account, accesses] = await Promise.all([
    findOne<Record<string, unknown> & { onboardingStatus?: string; signatureDate?: string }>(
      req,
      "partner-clients",
      clientId,
    ),
    req.payload
      .find({
        collection: "client-portal-accounts",
        where: { client: { equals: clientId } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      .then((r) => r.docs[0] as { active?: boolean } | undefined)
      .catch(() => undefined),
    req.payload
      .count({
        collection: "client-contacts",
        where: { client: { equals: clientId }, timPassword: { exists: true } },
        overrideAccess: true,
      })
      .then((r) => r.totalDocs)
      .catch(() => 0),
  ]);

  const sessionAt = (data?.sessionAt ?? originalDoc?.sessionAt) as string | null | undefined;
  const acquis: Record<string, boolean> = {
    "compte-espace-client": Boolean(account) && account?.active !== false,
    "rdv-prise-en-main": Boolean(sessionAt),
    "dossier-demarrage": ["transmis", "valide"].includes(client?.onboardingStatus ?? ""),
    provisionnement: accesses > 0,
    // Mise en production : chaque étape suit la fiche (voir lib/signing). Un
    // parcours ouvert sur une fiche où le devis est déjà déposé démarre donc
    // avec son étape acquise.
    ...Object.fromEntries(signingSteps(client ?? {}).map((st) => [st.key, st.done])),
  };

  const rattrape = pending.map((s) => s.key!).filter((key) => acquis[key]);
  if (!rattrape.length) return data;

  req.payload.logger.info(`[parcours] rattrapage : ${rattrape.join(", ")}.`);
  return { ...data, autoSteps: [...((data?.autoSteps as string[]) ?? []), ...rattrape] };
};

/**
 * Validation automatique : arme le compte à rebours des étapes dont le système
 * vient de CONSTATER le fait.
 *
 * On ne coche pas dans la seconde — l'étape passe en « auto » avec une échéance
 * (2 h par défaut). Pendant cette fenêtre, elle reste annulable d'un clic ;
 * après, elle est acquise. C'est le compromis demandé : plus rien à cocher pour
 * ce que le logiciel sait déjà, mais le droit de se raviser.
 *
 * Ne touche QUE les étapes encore « à faire » : une étape validée ou déjà armée
 * n'est jamais réarmée, sinon le délai repartirait à chaque enregistrement.
 */
const armAutoSteps: CollectionBeforeChangeHook = ({ data, originalDoc, operation }) => {
  const steps = (data?.steps ?? originalDoc?.steps ?? []) as RunStep[];
  if (!steps.length) return data;

  const armed = new Set<string>();
  // Lancer la phase VAUT la demande. Pas le Go/No-Go : celui-ci reste une
  // décision de TIM, qu'aucun automatisme ne prend à sa place.
  if (operation === "create") armed.add("demande");
  // Le créneau vient d'être réservé (par le client ou saisi à la main).
  const sessionAt = data?.sessionAt ?? originalDoc?.sessionAt;
  if (sessionAt && !originalDoc?.sessionAt) armed.add("rdv-prise-en-main");
  // Le bilan vient d'être réservé — la RÉSERVATION, pas le bilan lui-même :
  // celui-ci reste au partenaire, qui le coche une fois l'entretien tenu.
  const reviewAt = (data?.reviewAt ?? originalDoc?.reviewAt) as string | null | undefined;
  if (reviewAt && !originalDoc?.reviewAt) armed.add("rdv-bilan");

  // Ajoutées par les autres modules via le contexte (compte espace client,
  // transmission du dossier) : ils n'ont pas à connaître la forme des étapes.
  for (const key of ((data?.autoSteps ?? []) as string[]) ?? []) armed.add(key);

  /**
   * Rattrapage : un conseil d'usage DÉJÀ PARTI dont l'étape est restée « à
   * faire ». L'envoi arme l'étape depuis le 02/09/2026 ; un message parti
   * avant (SOUVET VMB, le 1er septembre) laissait son étape ouverte à jamais,
   * et comme elle est système — sans bouton — tout le parcours restait figé
   * derrière. On arme donc sur la foi du `sentAt` : c'est lui qui prouve que
   * le conseil est parti, et le délai compté depuis cette date est en général
   * déjà écoulé, l'étape est acquise sur-le-champ.
   */
  const emails = (data?.emails ?? originalDoc?.emails ?? []) as RunEmail[];
  const sentBy = new Map<string, string>();
  for (const e of emails) {
    const stepKey = stepDoneBySending(e.key);
    if (stepKey && typeof e.sentAt === "string" && e.sentAt) sentBy.set(stepKey, e.sentAt);
  }

  // `autoSteps` et `resetSteps` sont des canaux de passage, pas des données :
  // ils ne doivent pas être stockés.
  const { autoSteps: _drop, resetSteps: _reset, ...rest } = data ?? {};
  void _drop;
  const reset = new Set(((_reset ?? []) as string[]) ?? []);

  const at = new Date(Date.now() + AUTO_VALIDATE_DELAY_HOURS * 3_600_000).toISOString();
  const startDate = (data?.startDate ?? originalDoc?.startDate) as string | null | undefined;
  const endDate = (data?.endDate ?? originalDoc?.endDate) as string | null | undefined;
  let changed = false;
  const next = steps.map((s) => {
    // Le fait a disparu (voir disarmStep) : retour à « à faire ».
    if (s.key && reset.has(s.key) && (s.state ?? "a-faire") !== "a-faire") {
      changed = true;
      return { ...s, state: "a-faire", autoAt: null, doneAt: null, doneBy: null };
    }
    // Désarmement rétroactif : un parcours lancé avant cette règle a pu armer le
    // Go/No-Go. `isStepDone` l'empêche déjà de s'acquérir, mais tant que l'état
    // reste « auto » l'écran affiche un compte à rebours qui n'aboutira jamais —
    // il faut nettoyer la donnée, pas seulement neutraliser sa lecture.
    if (s.key && NEVER_AUTO_VALIDATE.has(s.key) && s.state === "auto") {
      changed = true;
      return { ...s, state: "a-faire", autoAt: null };
    }
    const state = (s.state ?? "a-faire") as string;

    const sentAt = s.key ? sentBy.get(s.key) : undefined;
    if (sentAt && state === "a-faire" && canAutoValidate(s)) {
      changed = true;
      return { ...s, state: "auto", autoAt: new Date(Date.parse(sentAt) + AUTO_VALIDATE_DELAY_HOURS * 3_600_000).toISOString() };
    }

    if (s.key && armed.has(s.key) && canAutoValidate(s)) {
      if (state === "a-faire") {
        changed = true;
        return { ...s, state: "auto", autoAt: at };
      }
      /**
       * Déjà en attente sur une échéance PLUS LOINTAINE : le fait constaté
       * l'avance. Jamais l'inverse — un constat rapproche l'acquisition, il ne
       * la repousse pas.
       *
       * C'est ce qui fait qu'un accès réellement transmis coche « Accès
       * distribués » sans attendre le lendemain de l'échéance.
       */
      if (state === "auto" && s.autoAt && Date.parse(s.autoAt) > Date.parse(at)) {
        changed = true;
        return { ...s, autoAt: at };
      }
    }

    return s;
  });

  /**
   * Étapes qui s'acquièrent d'elles-mêmes passé leur échéance : on pose la
   * date d'acquisition dès qu'elle est calculable, et on la SUIT si le
   * démarrage bouge. `isStepDone` fait le reste à la lecture — aucun travail
   * de fond n'est nécessaire pour basculer l'état.
   *
   * Jamais sur une étape déjà faite, ni sur une échéance déjà avancée par un
   * fait constaté : ce serait la repousser.
   *
   * Second passage, sur les étapes DÉJÀ armées par le premier : le préalable
   * (« Provisionnement des accès ») peut venir d'être armé dans cette même
   * requête, et l'acquisition d'ici doit le voir tout de suite — sinon elle
   * attendrait un enregistrement qui ne vient peut-être jamais.
   */
  const withSelf = next.map((s) => {
    const state = (s.state ?? "a-faire") as string;
    if (state === "fait") return s;
    const selfAt = selfValidationDate(s, startDate, endDate, sessionAt as string | null);
    if (!selfAt) return s;

    // Préalable pas fait : PAS de compte à rebours D'ÉCHÉANCE, quelle que soit
    // sa date. Un parcours armé avant cette règle, puis dont le démarrage a
    // bougé, garde une date qui ne correspond plus à rien : la comparer à
    // l'échéance courante le laisserait s'acquérir sur le vieux calendrier.
    // Un compte à rebours posé par un FAIT (accès transmis, + 2 h), lui, est
    // gardé : il dit qu'un accès a bel et bien circulé, même si l'étape de
    // provisionnement n'a pas été cochée — il ne serait pas honnête de
    // l'effacer, et on le réarmerait à chaque transmission pour l'écarter
    // aussitôt.
    if (!selfValidationAllowed(s, next)) {
      if (state === "auto" && !armed.has(s.key ?? "") && isDeadlineArming(s.autoAt)) {
        changed = true;
        return { ...s, state: "a-faire", autoAt: null };
      }
      return s;
    }

    if (state === "auto" && s.autoAt && Date.parse(s.autoAt) <= Date.parse(selfAt)) return s;
    if (s.state !== "auto" || s.autoAt !== selfAt) {
      changed = true;
      return { ...s, state: "auto", autoAt: selfAt };
    }
    return s;
  });

  // Rien à armer ni à désarmer : on ne réécrit pas le tableau des étapes pour
  // rien — une mise à jour qui ne les touche pas ne doit pas les republier.
  if (!changed) return rest;
  return { ...rest, steps: withSelf };
};

/**
 * Une étape dont TIM est l'acteur ne se valide que par un admin.
 *
 * L'écran masque déjà le bouton, mais un partenaire peut appeler l'API : la
 * règle doit vivre côté serveur, sinon elle n'existe pas. Le Go/No-Go engage
 * TIM vis-à-vis du client — le laisser cocher par le demandeur viderait la
 * validation de son sens.
 *
 * Les écritures SYSTÈME (routes de l'espace client, armement automatique) n'ont
 * pas d'utilisateur : elles passent, c'est le logiciel qui constate un fait.
 */
const guardAdminSteps: CollectionBeforeChangeHook = ({ data, originalDoc, req }) => {
  const next = (data?.steps ?? []) as RunStep[];
  const previous = (originalDoc?.steps ?? []) as RunStep[];
  if (!next.length || !previous.length) return data;
  if (!req.user || hasAdminRole(req.user)) return data;

  const before = new Map(previous.map((s) => [s.key, s]));
  for (const step of next) {
    if (!isAdminStep(step)) continue;
    const old = before.get(step.key);
    if (!old) continue;
    if ((step.state ?? "a-faire") !== (old.state ?? "a-faire")) {
      throw new Error(
        `L'étape « ${step.label ?? step.key} » est réservée à l'équipe TIM : vous ne pouvez pas la valider.`,
      );
    }
  }
  return data;
};

/**
 * Une étape que le système CONSTATE ne se coche pas à la main.
 *
 * L'écran ne propose plus le bouton, mais un bouton retiré n'est qu'un
 * affichage : l'onglet « Correction manuelle » et l'API permettent la même
 * écriture. Or cocher « Création du compte espace client » sans avoir créé le
 * compte ne crée rien et n'envoie rien — le parcours affiche une étape verte et
 * le client n'a jamais reçu son invitation. C'est exactement ce que cette règle
 * empêche : pour avancer, on fait le geste, et le geste coche l'étape.
 *
 * Seul le passage « à faire » → « fait » est refusé. Acter tout de suite une
 * validation automatique déjà armée (« auto » → « fait ») reste permis : le fait
 * est constaté, on ne fait qu'écourter le délai de grâce.
 *
 * Les écritures SYSTÈME (routes de l'espace client, armement automatique) n'ont
 * pas d'utilisateur : ce sont elles qui constatent, elles passent.
 */
const guardSystemSteps: CollectionBeforeChangeHook = ({ data, originalDoc, req }) => {
  const next = (data?.steps ?? []) as RunStep[];
  const previous = (originalDoc?.steps ?? []) as RunStep[];
  if (!next.length || !previous.length || !req.user) return data;
  // Le logiciel qui constate un fait (voir withSystemWrite), pas un humain qui coche.
  if ((req.context as Record<string, unknown> | undefined)?.[JOURNEY_SYSTEM_WRITE]) return data;

  const before = new Map(previous.map((s) => [s.key, s]));
  for (const step of next) {
    const def = step.key ? SYSTEM_STEPS[step.key] : undefined;
    if (!def) continue;
    const old = before.get(step.key);
    if (!old) continue;
    if ((step.state ?? "a-faire") === "fait" && (old.state ?? "a-faire") === "a-faire") {
      throw new Error(
        `L'étape « ${step.label ?? step.key} » se coche toute seule ${def.trigger}. ` +
          (def.action
            ? def.action.hint
            : "Elle ne se valide pas à la main : rien ne se produirait."),
      );
    }
  }
  return data;
};

/**
 * Une étape DATÉE ne se coche pas avant son jour.
 *
 * Un relevé d'usage « avant bilan » coché cinq jours avant ne constate rien ;
 * un bilan ne s'est pas tenu avant son créneau. L'écran cache déjà le bouton,
 * mais un bouton caché n'est qu'un affichage : l'agenda du tableau de bord,
 * l'onglet « Correction manuelle » et l'API permettent la même écriture. La
 * règle vit donc ici, pour tout le monde — voir NOT_BEFORE_DUE.
 *
 * Seul le passage « à faire » → « fait » est visé. Les écritures SYSTÈME n'ont
 * pas d'utilisateur : elles ne cochent jamais ces étapes-là.
 */
const guardDatedSteps: CollectionBeforeChangeHook = ({ data, originalDoc, req }) => {
  const next = (data?.steps ?? []) as RunStep[];
  const previous = (originalDoc?.steps ?? []) as RunStep[];
  if (!next.length || !previous.length || !req.user) return data;
  // Le logiciel qui constate un fait (voir withSystemWrite), pas un humain qui coche.
  if ((req.context as Record<string, unknown> | undefined)?.[JOURNEY_SYSTEM_WRITE]) return data;

  const ctx = {
    startDate: (data?.startDate ?? originalDoc?.startDate) as string | null,
    endDate: (data?.endDate ?? originalDoc?.endDate) as string | null,
    sessionAt: (data?.sessionAt ?? originalDoc?.sessionAt) as string | null,
    reviewAt: (data?.reviewAt ?? originalDoc?.reviewAt) as string | null,
  };
  const before = new Map(previous.map((s) => [s.key, s]));
  for (const step of next) {
    const old = before.get(step.key);
    if (!old || (step.state ?? "a-faire") !== "fait" || (old.state ?? "a-faire") === "fait") continue;
    const opens = tooEarlyToValidate(step as never, ctx);
    if (opens) {
      const jour = new Date(opens).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long" });
      throw new Error(
        `L'étape « ${step.label ?? step.key} » se fait le ${jour}, pas avant : c'est ce jour-là que le constat a un sens.`,
      );
    }
  }
  return data;
};

/**
 * La STRUCTURE du parcours appartient à TIM ; son AVANCEMENT appartient à ceux
 * qui le suivent.
 *
 * L'onglet « Correction manuelle » est masqué aux partenaires, mais un onglet
 * masqué n'est qu'un affichage : la même écriture reste possible par l'API. Ce
 * hook rétablit donc, pour tout non-admin, les champs qu'il n'a pas à toucher.
 *
 * On ne REFUSE pas l'enregistrement, on le nettoie : le partenaire valide ses
 * étapes et ajuste ses dates d'envoi dans le même formulaire, qui renvoie
 * forcément les champs structurels tels qu'il les a reçus. Lever une erreur
 * bloquerait un usage parfaitement légitime pour une donnée qu'il n'a pas
 * modifiée.
 *
 * Ce qu'un partenaire peut écrire :
 *   étapes  → state, doneAt, doneBy, note      (valider, annuler, commenter)
 *   envois  → scheduledAt, overridden          (décaler une date, dans sa fenêtre)
 *
 * Il ne peut ni AJOUTER ni SUPPRIMER de ligne : la liste reste celle du modèle.
 */
const STEP_OWN_FIELDS = ["state", "doneAt", "doneBy", "note"] as const;
const EMAIL_OWN_FIELDS = ["scheduledAt", "overridden"] as const;

/**
 * Écriture faite par le LOGICIEL, qui constate un fait qu'il a lui-même produit.
 *
 * `sentAt` n'est pas dans EMAIL_OWN_FIELDS, et ne doit pas y entrer : un
 * partenaire qui pourrait l'écrire depuis la fiche ferait taire un envoi sans
 * qu'il soit jamais parti. Mais le hook qui vient d'envoyer l'e-mail, lui, a le
 * droit de le dire — et il s'exécute sur la requête de ce partenaire, donc avec
 * son utilisateur.
 *
 * D'où ce drapeau, posé sur `req.context` : il distingue « le logiciel note ce
 * qu'il a fait » de « l'utilisateur modifie la fiche », là où `!req.user` ne
 * suffit plus dès qu'on rejoint la transaction en cours. Il est hors d'atteinte
 * d'un client HTTP, qui ne peut pas peupler `req.context`.
 */
/** Même drapeau que la fonction d'envoi partagée : deux constantes auraient fini par diverger. */
const SYSTEM_WRITE = JOURNEY_SYSTEM_WRITE;

/** Reprend la ligne d'origine, en n'y appliquant que les champs autorisés. */
function mergeAllowed<T extends Record<string, unknown>>(
  original: T,
  incoming: T | undefined,
  allowed: readonly string[],
): T {
  if (!incoming) return original;
  const out: Record<string, unknown> = { ...original };
  for (const field of allowed) {
    if (field in incoming) out[field] = incoming[field];
  }
  return out as T;
}

/**
 * Exporté pour le banc de test : c'est une règle de SÉCURITÉ (qui a le droit
 * d'écrire quoi sur les lignes du modèle), et une règle de sécurité qu'on ne
 * peut pas exécuter dans un test finit par n'être vérifiée par personne.
 */
export const guardStructuralEdits: CollectionBeforeChangeHook = ({ data, originalDoc, req }) => {
  // Écritures SYSTÈME (routes de l'espace client, hooks) : pas d'utilisateur, ou
  // drapeau explicite quand le hook réutilise la requête de l'utilisateur. Dans
  // les deux cas c'est le logiciel qui constate un fait. Les admins passent aussi.
  if (!req.user || hasAdminRole(req.user)) return data;
  if ((req.context as Record<string, unknown> | undefined)?.[SYSTEM_WRITE]) return data;
  if (!originalDoc) return data;

  const next = { ...data };

  const originalSteps = (originalDoc.steps ?? []) as RunStep[];
  const originalEmails = (originalDoc.emails ?? []) as RunEmail[];

  // Un tableau VIDE à l'origine n'a rien à protéger, et ce qui arrive n'est pas
  // une modification : c'est `snapshotSteps` qui recopie le modèle sur un
  // parcours lancé avant que ces lignes n'existent. Repartir de l'original le
  // réduirait à néant — et le parcours n'aurait jamais ses envois, jusqu'à ce
  // qu'un admin l'enregistre.
  if (Array.isArray(data?.steps) && originalSteps.length > 0) {
    const incoming = new Map(
      (data.steps as RunStep[]).filter((s) => s.key).map((s) => [s.key, s]),
    );
    // On repart de l'ORIGINAL : une ligne ajoutée disparaît, une ligne
    // supprimée revient, et l'ordre du modèle est préservé.
    next.steps = originalSteps.map((original) =>
      mergeAllowed(original, incoming.get(original.key), STEP_OWN_FIELDS),
    );
  }

  if (Array.isArray(data?.emails) && originalEmails.length > 0) {
    const incoming = new Map(
      (data.emails as RunEmail[]).filter((e) => e.key).map((e) => [e.key, e]),
    );
    next.emails = originalEmails.map((original) =>
      mergeAllowed(original, incoming.get(original.key), EMAIL_OWN_FIELDS),
    );
  }

  return next;
};

/**
 * Recalcule tout ce qui est dérivé : date de fin, avancement, étape courante et
 * statut. Un seul endroit — les colonnes de liste, la barre d'étapes et les
 * futures alertes lisent le même état, jamais un calcul refait ailleurs.
 */
const computeState: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const steps = (data?.steps ?? originalDoc?.steps ?? []) as RunStep[];
  const startDate = (data?.startDate ?? originalDoc?.startDate ?? null) as string | null;
  const durationWeeks = (data?.durationWeeks ?? originalDoc?.durationWeeks ?? DEFAULT_DURATION_WEEKS) as number;
  const extensions = (data?.extensions ?? originalDoc?.extensions ?? []) as { days?: number }[];

  const endDate = computeEndDate(startDate, durationWeeks, totalExtensionDays(extensions));

  // `isStepDone` traite les étapes en validation automatique dont le délai est
  // écoulé : l'échéance suffit, sans réenregistrement ni travail de fond.
  const done = new Set(steps.filter((s) => isStepDone(s)).map((s) => s.key));
  const current = steps.find((s) => !isStepDone(s));

  // Statut dérivé, SAUF si le parcours a été clos à la main (perdu / annulé) :
  // une décision humaine ne doit pas être écrasée par le calcul.
  const previous = (data?.status ?? originalDoc?.status ?? "preparation") as string;
  const status = deriveRunStatus({
    journeyKey: (data?.journeyKey ?? originalDoc?.journeyKey) as string | null | undefined,
    steps,
    decision: (data?.decision ?? originalDoc?.decision) as string | null | undefined,
    previous,
  });

  // Les dates d'envoi suivent le calendrier, sauf celles reprises à la main.
  const emails = computeEmailSchedule(
    (data?.emails ?? originalDoc?.emails ?? []) as RunEmail[],
    startDate,
    endDate,
    // Le rappel de la veille s'accroche au créneau, pas au démarrage : sans
    // cette date il n'a pas d'échéance, donc il ne part pas. Il en reçoit une
    // dès que le client réserve — la réservation enregistre le parcours, ce
    // hook tourne, et l'envoi se programme tout seul.
    (data?.sessionAt ?? originalDoc?.sessionAt) as string | null | undefined,
    // Même chose pour le rappel du BILAN, accroché à son propre créneau.
    (data?.reviewAt ?? originalDoc?.reviewAt) as string | null | undefined,
  );

  // Une date reprise à la main est gardée TELLE QUELLE : le calendrier propose,
  // la main décide (voir journey.ts, « La date d'un envoi se règle librement »).

  return {
    ...data,
    endDate,
    emails,
    status,
    stepsTotal: steps.length,
    stepsDone: done.size,
    progressPct: steps.length ? Math.round((done.size / steps.length) * 100) : 0,
    currentStepKey: current?.key ?? null,
    currentStepLabel: current?.label ?? null,
  };
};

/**
 * Session « sur place » : pré-remplit l'adresse avec celle du client plutôt que
 * de la faire retaper. Ne s'applique QUE si le champ est vide — une adresse
 * corrigée à la main (autre site, autre agence) ne doit jamais être réécrite.
 */
const defaultSessionLocation: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  if (data?.sessionMode !== "sur-place") return data;
  if ((data?.sessionLocation ?? originalDoc?.sessionLocation)?.trim?.()) return data;

  const clientId = idOf(data?.client ?? originalDoc?.client);
  if (clientId == null) return data;

  const client = await findOne<{ billingAddress?: string; billingAddressComplement?: string }>(
    req,
    "partner-clients",
    clientId,
  );
  const address = [client?.billingAddress, client?.billingAddressComplement]
    .filter(Boolean)
    .join(", ")
    .trim();

  return address ? { ...data, sessionLocation: address } : data;
};

/** Titre lisible de la fiche (useAsTitle) : « ENTREPRISE — nom du parcours ». */
const computeDisplayName: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const clientId = idOf(data?.client ?? originalDoc?.client);
  const journeyId = idOf(data?.journey ?? originalDoc?.journey);
  const client = clientId != null ? await findOne<{ companyName?: string }>(req, "partner-clients", clientId) : null;
  const journey = journeyId != null ? await findOne<JourneyDoc>(req, "marketing-journeys", journeyId) : null;
  const parts = [client?.companyName, journey?.title].filter(Boolean);
  return { ...data, displayName: parts.length ? parts.join(" — ") : "Phase de test" };
};

/**
 * Tient l'agenda du partenaire aligné sur le créneau de prise en main.
 *
 * Ce hook est le SEUL déclencheur : que le créneau vienne de l'espace client ou
 * d'une saisie à la main dans cette fiche, il produit le même événement et le
 * même lien de visio. Auparavant seule la réservation client créait l'événement,
 * et un créneau saisi ici restait sans lien — en silence.
 *
 * L'écriture en retour passe par `req.context` pour ne pas se rappeler
 * elle-même : sans ce drapeau, chaque synchronisation en relancerait une.
 */
const SKIP = "skipSessionCalendar";

const syncSessionCalendar: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const ctx = (req.context ?? {}) as Record<string, unknown>;
  if (ctx[SKIP]) return doc;

  const before = (previousDoc?.sessionAt ?? null) as string | null;
  const after = (doc?.sessionAt ?? null) as string | null;
  // Le mode et le lieu comptent autant que l'horaire : passer de visio à sur
  // place doit retirer la conférence, sinon le client se connecte au lieu de se
  // déplacer, et une adresse corrigée doit suivre dans l'invitation.
  const modeChanged = (previousDoc?.sessionMode ?? null) !== (doc?.sessionMode ?? null);
  const placeChanged = (previousDoc?.sessionLocation ?? null) !== (doc?.sessionLocation ?? null);
  /**
   * Rattrapage : créneau déjà posé mais sans événement — cas d'un agenda
   * connecté APRÈS coup. Sans ça, le lien n'arriverait jamais.
   *
   * SAUF si un lien de visio est déjà renseigné. Il a alors été collé à la main,
   * parce que le rendez-vous a été calé autrement — au téléphone, dans l'agenda
   * personnel du partenaire. Créer un événement produirait un SECOND lien, qui
   * viendrait écraser celui que le client a déjà reçu : il se connecterait à une
   * visio où personne ne l'attend. Un lien posé à la main est une décision, pas
   * un manque à combler.
   *
   * Le bouton « Mettre à l'agenda » reste disponible pour forcer, lui.
   */
  const missingEvent = Boolean(after) && !doc?.sessionEventId && !doc?.sessionLink;
  if (before === after && !modeChanged && !placeChanged && !missingEvent) return doc;

  const result = await syncSessionEvent(req.payload, doc as never, before);
  if (result.action === "none" && result.eventId === undefined) return doc;

  ctx[SKIP] = true;
  try {
    await req.payload.update({
      collection: "journey-runs",
      id: doc.id,
      data: sessionSyncPatch(result),
      overrideAccess: true,
      req,
    });
  } catch (err) {
    req.payload.logger.error(`[agenda] écriture du lien sur le parcours ${doc.id} échouée : ${err}`);
  } finally {
    delete ctx[SKIP];
  }
  return doc;
};

/**
 * Même chose pour le BILAN de fin de test.
 *
 * Un hook à part plutôt qu'une condition de plus dans le précédent : les deux
 * rendez-vous bougent indépendamment, et mêler leurs conditions rendrait
 * illisible ce qui déclenche quoi. Le mécanisme, lui, est partagé — c'est
 * `syncSessionEvent` qui sait faire, on lui dit seulement DE QUEL rendez-vous
 * il s'agit.
 *
 * La modalité est celle de la prise en main : mêmes gens, même façon de se
 * voir. Elle est donc surveillée ici aussi — passer de visio à sur place doit
 * retirer la conférence des DEUX événements.
 */
const syncReviewCalendar: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const ctx = (req.context ?? {}) as Record<string, unknown>;
  if (ctx[SKIP]) return doc;

  const before = (previousDoc?.reviewAt ?? null) as string | null;
  const after = (doc?.reviewAt ?? null) as string | null;
  const modeChanged = (previousDoc?.sessionMode ?? null) !== (doc?.sessionMode ?? null);
  const placeChanged = (previousDoc?.sessionLocation ?? null) !== (doc?.sessionLocation ?? null);
  const missingEvent = Boolean(after) && !doc?.reviewEventId && !doc?.reviewLink;
  if (before === after && !modeChanged && !placeChanged && !missingEvent) return doc;

  const result = await syncSessionEvent(req.payload, doc as never, before, "bilan");
  if (result.action === "none" && result.eventId === undefined) return doc;

  ctx[SKIP] = true;
  try {
    await req.payload.update({
      collection: "journey-runs",
      id: doc.id,
      data: sessionSyncPatch(result, "bilan"),
      overrideAccess: true,
      req,
    });
  } catch (err) {
    req.payload.logger.error(`[agenda] écriture du lien de bilan sur ${doc.id} échouée : ${err}`);
  } finally {
    delete ctx[SKIP];
  }
  return doc;
};

/**
 * Répercute l'avancement du parcours sur le STATUT du client apporté — c'est
 * le parcours qui pilote la fiche, pas l'inverse :
 *   phase de test lancée (préparation) → « En phase de test »
 *   test démarré                       → « En phase de test »
 *   parcours gagné                     → « Actif »  (⇒ facturation + commission)
 *   parcours perdu                     → « Archivé »
 *   No-Go (annulé) avant démarrage     → retour « En attente d'engagement »,
 *                                        seulement si c'est ce parcours qui
 *                                        avait passé la fiche en test.
 *
 * La PRÉPARATION compte déjà comme « en phase de test » : dès qu'un partenaire
 * a lancé le parcours, l'opportunité n'est plus un prospect en attente — elle a
 * un lundi de démarrage, un dossier à remplir, une session à caler. La laisser
 * « En attente d'engagement » jusqu'au provisionnement faisait mentir la liste
 * des prospects (Instalclim, 11/09/2026).
 *
 * N'écrit QUE si le statut change réellement, pour ne pas réenregistrer la fiche
 * client (et son historique de CA) à chaque sauvegarde du parcours.
 */
const syncClientStatus: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const status = doc?.status as string | undefined;
  if (!status || status === previousDoc?.status) return doc;

  const production = doc?.journeyKey === PRODUCTION_KEY;
  const target = clientStatusForRun(doc?.journeyKey, status);
  const clientId = idOf(doc?.client);
  if (!target || clientId == null) return doc;

  const client = await findOne<{ clientStatus?: string; contractStartDate?: string | null }>(
    req,
    "partner-clients",
    clientId,
  );
  if (client?.clientStatus === target) return doc;
  // Jamais de retour en arrière depuis un contrat : une fiche déjà Gagnée
  // (ou résiliée, archivée) ne redevient pas « En signature » parce qu'un
  // ancien parcours de test se réenregistre.
  if (["actif", "resilie", "archive"].includes(client?.clientStatus ?? "") && target !== "archive") return doc;
  // Un No-Go ne ramène en arrière QUE ce que le parcours avait avancé : une
  // fiche restée au pipeline pour une autre raison n'a pas à bouger.
  // Idem pour « Perdu » (02/12/2026) : une fiche déjà « Perdue » ou « En attente
  // longue » garde son statut — le parcours se clôt, l'affaire est déjà classée.
  if ((status === "annule" || status === "perdu") && client?.clientStatus !== "en-test") return doc;

  /**
   * Affaire gagnée : c'est la date de début de contrat qui déclenche le calcul
   * des licences (voir isBillableClient). Sans elle, le client passerait
   * « Gagnée » à zéro euro sans que rien ne l'explique.
   *
   * Par défaut, le contrat commence à la FIN de la phase de test : c'est le jour
   * où le client cesse d'essayer et commence à payer. À défaut de date de fin
   * (parcours sans calendrier), aujourd'hui. Une date déjà posée à la main n'est
   * jamais écrasée.
   */
  // En mise en production, pas de fin de test : le contrat démarre à la date
  // prévue AU CONTRAT signé, à défaut à l'activation (jour où les licences
  // payantes s'ouvrent).
  const fromContract =
    target === "actif" && !client?.contractStartDate && production
      ? await contractStartOf(req.payload, clientId, req).catch(() => null)
      : null;
  const contractStart =
    target === "actif" && !client?.contractStartDate
      ? (fromContract ? `${fromContract.date}T10:00:00.000Z` : null) ||
        (!production && (doc?.endDate as string | undefined)) ||
        new Date().toISOString()
      : null;

  // C'est le parcours qui pilote le statut : il ne doit pas se heurter au
  // garde-fou « pas de test sans date » (requireTestSchedule), qui protège les
  // changements de statut faits À LA MAIN. Le drapeau est posé sur `req.context`
  // (et non passé en option) pour être certain qu'il atteigne le hook, puis
  // RETIRÉ : le laisser ouvrirait une brèche pour le reste de la requête.
  const ctx = (req.context ?? {}) as Record<string, unknown>;
  ctx.fromJourneySync = true;
  try {
    await req.payload.update({
      collection: "partner-clients",
      id: clientId,
      data: {
        clientStatus: target,
        ...(contractStart ? { contractStartDate: contractStart } : {}),
      } as never,
      overrideAccess: true,
      req,
    });
    req.payload.logger.info(`[parcours] client ${clientId} → statut « ${target} » (parcours ${status}).`);
  } catch (err) {
    req.payload.logger.error(`[parcours] synchronisation du statut client ${clientId} échouée : ${err}`);
  } finally {
    delete ctx.fromJourneySync;
  }
  return doc;
};

/**
 * Note qu'un envoi vient de partir, pour que la séquence programmée ne le
 * refasse pas. Silencieux : un marquage raté ne doit pas annuler l'e-mail déjà
 * envoyé — au pire il partira une seconde fois, ce qui vaut mieux que jamais.
 *
 * ⚠️ `req` PLUTÔT que `payload`, et ce n'est pas un détail de style.
 *
 * Les trois appelants sont des `afterChange` de CETTE collection : la ligne du
 * parcours est donc verrouillée par la transaction en cours. Hors transaction,
 * cette écriture attendait un verrou que seule sa propre requête pouvait
 * relâcher — un interblocage, jusqu'au délai, avalé par le `.catch`. À la
 * création, pire : la ligne n'était même pas encore visible, l'update partait
 * en « not found » immédiat.
 *
 * Résultat constaté en base le 31/08/2026 : `demande-recue` à `sent_at = null`
 * sur les QUATRE parcours, alors que l'alerte était bien partie chez TIM — la
 * barre d'étapes annonçait indéfiniment un message en attente. Les marquages
 * faits depuis les routes API, eux, étaient tous corrects : le motif ne laissait
 * aucun doute.
 */
async function markEmailSent(
  req: PayloadRequest,
  runId: number | string,
  emails: RunEmail[],
  key: string,
): Promise<void> {
  if (!emails.some((e) => e.key === key && !e.sentAt)) return;

  try {
    await withSystemWrite(req, () =>
      req.payload.update({
        collection: "journey-runs",
        id: runId,
        data: {
          emails: emails.map((e) => (e.key === key ? { ...e, sentAt: new Date().toISOString() } : e)),
        } as never,
        overrideAccess: true,
        req,
      }),
    );
  } catch (err) {
    req.payload.logger.error(`[parcours] marquage de « ${key} » sur ${runId} échoué : ${err}`);
  }
}

/**
 * Demande à TIM de rédiger le devis dès que le client a dit oui.
 *
 * Le partenaire TRANSMET le devis mais ne le rédige pas : sans cet envoi,
 * l'étape « Devis transmis » attendrait un document que personne n'a été
 * chargé de produire.
 *
 * Déclenché par la validation de l'étape « Décision du client », et jamais en
 * cas d'abandon — inutile de chiffrer une offre qu'on ne fera pas.
 */
const notifyQuoteNeeded: CollectionAfterChangeHook = async ({ doc, operation, req }) => {
  // À l'OUVERTURE de la mise en production : c'est elle qui dit que le client
  // continue — après un test (« Je continue ») comme sans test (« En signature »).
  if (operation !== "create" || doc?.journeyKey !== PRODUCTION_KEY) return doc;

  const clientId = idOf(doc?.client);
  const partnerId = idOf(doc?.partner);
  const client = clientId != null
    ? await findOne<{
        companyName?: string;
        siren?: string;
        email?: string;
        raisonSociale?: string;
        billingAddress?: string;
        caPaye?: number;
        licences?: Record<string, number | undefined>;
      }>(req, "partner-clients", clientId)
    : null;
  const partner = partnerId != null
    ? await findOne<{ displayName?: string; email?: string }>(req, "partners", partnerId)
    : null;

  // Notification APRÈS la réponse : celui qui a cliqué n'attend pas qu'un
  // e-mail parte, il attend son écran. Voir core/lib/after-response.ts.
  afterResponse(
    () =>
      notifyAdminsQuoteNeeded(
        req.payload,
        { id: doc.id, endDate: doc.endDate },
        {
          client: client ? { id: clientId ?? undefined, ...client } : null,
          partner: partner ? { id: partnerId ?? undefined, ...partner } : null,
        },
      ),
    (e) => req.payload.logger.error(`[parcours] alerte « devis à rédiger » échouée : ${e}`),
  );

  return doc;
};

/**
 * Ouvrir une mise en production lance le process de signature de la fiche,
 * quel que soit le chemin — y compris une création depuis la liste « Parcours
 * clients », qui ne passe pas la fiche « En signature ». Voir markSigningStarted.
 */
const startSigningOnProduction: CollectionAfterChangeHook = async ({ doc, operation, req }) => {
  if (operation !== "create" || doc?.journeyKey !== PRODUCTION_KEY) return doc;
  const clientId = idOf(doc?.client);
  if (clientId != null) await markSigningStarted(req.payload, clientId, req);
  return doc;
};

/**
 * Valider « Dossier vérifié par TIM » VERROUILLE le dossier du client.
 *
 * Le geste et son effet au même endroit : cocher l'étape passe l'état du dossier
 * à « Validé », ce qui ferme la saisie côté client. Auparavant il fallait aller
 * changer un menu déroulant à l'autre bout de la fiche — personne n'y pensait, et
 * le client restait indéfiniment « en attente de validation ».
 */
const lockDossierOnValidation: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const wasDone = ((previousDoc?.steps ?? []) as RunStep[]).find((s) => s.key === "validation-dossier");
  const isDone = ((doc?.steps ?? []) as RunStep[]).find((s) => s.key === "validation-dossier");
  if (!isDone || isStepDone(wasDone ?? {}) || !isStepDone(isDone)) return doc;

  const clientId = idOf(doc?.client);
  if (clientId == null) return doc;

  const client = await findOne<{ onboardingStatus?: string }>(req, "partner-clients", clientId);
  if (client?.onboardingStatus === "valide") return doc;

  try {
    await req.payload.update({
      collection: "partner-clients",
      id: clientId,
      data: { onboardingStatus: "valide" },
      overrideAccess: true,
      // `req` : indispensable. Sans lui cette écriture sort de la transaction en
      // cours, et le hook du client qui suit va vouloir réarmer l'étape sur CE
      // parcours — dont la ligne est encore verrouillée par la transaction qui
      // nous a appelés. La requête se bloque, puis tout est annulé.
      req,
    });
    req.payload.logger.info(`[parcours] dossier du client ${clientId} verrouillé (vérifié par TIM).`);
  } catch (err) {
    req.payload.logger.error(`[parcours] verrouillage du dossier ${clientId} échoué : ${err}`);
  }
  return doc;
};

/**
 * Le Go de TIM OUVRE l'espace client. C'est tout ce qu'il y avait à « créer ».
 *
 * L'adresse est connue depuis le démarrage (elle porte toute la séquence) ; il
 * ne restait qu'un droit d'accès à accorder, et une décision pour l'accorder :
 * le Go/No-Go. Les deux sont donc le même geste. Personne ne saisit deux fois
 * une adresse déjà là, et aucun client refusé ne reçoit « votre espace est
 * ouvert » avant que TIM ait tranché.
 *
 * L'activation déclenche l'invitation et coche l'étape (hooks de
 * ClientPortalAccounts) : ce hook-ci ne fait qu'accorder le droit.
 */
const openPortalOnGo: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const wasDone = ((previousDoc?.steps ?? []) as RunStep[]).find((s) => s.key === "validation-admin");
  const isDone = ((doc?.steps ?? []) as RunStep[]).find((s) => s.key === "validation-admin");
  if (!isDone || isStepDone(wasDone ?? {}) || !isStepDone(isDone)) return doc;

  const clientId = idOf(doc?.client);
  if (clientId == null) return doc;

  try {
    const existing = await req.payload.find({
      collection: "client-portal-accounts",
      where: { client: { equals: clientId } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });
    const account = existing.docs[0] as { id: number | string; active?: boolean } | undefined;

    if (account) {
      // Accès en attente du Go : l'activer suffit, ses propres hooks envoient
      // l'invitation et cochent l'étape.
      if (account.active === false) {
        await req.payload.update({
          collection: "client-portal-accounts",
          id: account.id,
          data: { active: true },
          overrideAccess: true,
          // Cet accès va, par ses propres hooks, cocher une étape de CE
          // parcours. Hors transaction, il tenterait de verrouiller une ligne
          // que la nôtre tient encore : la requête se bloquerait.
          req,
        });
        return doc;
      }

      // Accès DÉJÀ ouvert — et c'est le piège : un accès hérité d'un test
      // précédent (supprimer une phase de test ne supprime pas l'accès, qui
      // appartient au client) laissait le Go sans rien faire, donc un client
      // jamais invité pour CE test-ci. Ce qui doit être vrai après le Go n'est
      // pas « l'accès existe » mais « le client a reçu son invitation pour ce
      // parcours ». `sendJourneyEmail` se garde lui-même du doublon : il ne
      // renvoie rien si la ligne d'envoi de CE parcours porte déjà un `sentAt`.
      await armAutoStep(req.payload, clientId, "compte-espace-client", req);
      const sent = await sendJourneyEmailForClient(
        req.payload,
        clientId,
        "invitation-espace-client",
        undefined,
        req,
      );
      if (!sent.sent && sent.reason !== "already_sent") {
        req.payload.logger.warn(
          `[parcours] Go validé, accès déjà ouvert, mais invitation NON envoyée (${sent.reason}).`,
        );
      }
      return doc;
    }

    // Aucune ligne : parcours créé hors du modal de démarrage. On ouvre sur
    // l'adresse de la fiche plutôt que d'attendre une saisie que personne ne
    // sait devoir faire — et si elle manque, on le DIT.
    const client = await findOne<{ email?: string }>(req, "partner-clients", clientId);
    if (!client?.email) {
      req.payload.logger.warn(
        `[parcours] Go validé pour le client ${clientId}, mais aucune adresse : espace client non ouvert.`,
      );
      return doc;
    }
    await req.payload.create({
      collection: "client-portal-accounts",
      data: { client: Number(clientId), email: client.email, active: true },
      overrideAccess: true,
      req, // même raison qu'au-dessus : la création coche une étape d'ici.
    });
  } catch (err) {
    req.payload.logger.error(`[parcours] ouverture de l'espace client ${clientId} échouée : ${err}`);
  }
  return doc;
};

/**
 * Passe la main à TIM quand le partenaire demande le contrat.
 *
 * Le partenaire fait le devis, TIM rédige le contrat : valider l'étape
 * « Demande de contrat à TIM » EST la demande. L'envoi était déclaré dans le
 * modèle (enveloppe affichée sur la ligne) mais aucun code ne le déclenchait —
 * la validation ne faisait donc rien d'autre que cocher une case.
 */
const notifyContractNeeded: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  // Le devis signé vient d'être constaté (étape armée, sans attendre la fin du
  // délai d'annulation) : le contrat est la suite, TIM le rédige.
  const was = ((previousDoc?.steps ?? []) as RunStep[]).find((s) => s.key === "devis-signe");
  const now = ((doc?.steps ?? []) as RunStep[]).find((s) => s.key === "devis-signe");
  if (!now || (now.state ?? "a-faire") === "a-faire" || (was && (was.state ?? "a-faire") !== "a-faire")) return doc;

  const clientId = idOf(doc?.client);
  const partnerId = idOf(doc?.partner);
  const client = clientId != null
    ? await findOne<{ companyName?: string }>(req, "partner-clients", clientId)
    : null;
  const partner = partnerId != null
    ? await findOne<{ displayName?: string }>(req, "partners", partnerId)
    : null;

  afterResponse(
    () =>
      notifyAdminsContractNeeded(
        req.payload,
        { id: doc.id },
        {
          clientId: clientId ?? undefined,
          clientName: client?.companyName ?? null,
          partnerName: partner?.displayName ?? null,
        },
      ),
    (e) => req.payload.logger.error(`[parcours] alerte « contrat à établir » échouée : ${e}`),
  );

  return doc;
};

/**
 * Mise en production : une étape du CLIENT vient d'être franchie — on dit au
 * partenaire ce qu'il doit faire ensuite (« créer le devis », « déposer le
 * contrat »), et à TIM quand c'est à lui d'agir (activation).
 *
 * Au moment où l'étape s'ARME (constat sur la fiche), sans attendre la fin du
 * délai d'annulation : la suite n'a pas à patienter deux heures.
 *
 * Plusieurs étapes franchies d'un coup (ouverture du parcours sur une fiche
 * déjà remplie) : seule la plus avancée est annoncée — c'est elle qui dit quoi
 * faire maintenant ; trois e-mails d'affilée noieraient le seul qui compte.
 *
 * Le partenaire qui a fait le geste lui-même (il a complété la fiche, déposé le
 * devis signé reçu par e-mail) n'est pas prévenu de ce qu'il vient de faire.
 */
const PRODUCTION_MILESTONES: ProductionMilestone[] = ["entreprise", "devis-signe", "contrat-signe"];

const notifyProductionStepHook: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  if (doc?.journeyKey !== PRODUCTION_KEY) return doc;
  const stateOf = (steps: unknown, key: string) =>
    (((steps ?? []) as RunStep[]).find((s) => s.key === key)?.state ?? "a-faire") as string;
  const crossed = PRODUCTION_MILESTONES.filter(
    (key) => stateOf(doc?.steps, key) !== "a-faire" && stateOf(previousDoc?.steps, key) === "a-faire",
  );
  const milestone = crossed.at(-1);
  if (!milestone) return doc;

  const clientId = idOf(doc?.client);
  const partnerId = idOf(doc?.partner);
  if (clientId == null) return doc;
  const [client, partner] = await Promise.all([
    findOne<{ companyName?: string }>(req, "partner-clients", clientId),
    partnerId != null ? findOne<{ displayName?: string; email?: string }>(req, "partners", partnerId) : null,
  ]);
  const byThisPartner =
    isPartnerMetier(req.user) && partnerId != null && String(partnerIdOf(req.user)) === String(partnerId);

  afterResponse(
    // Après la réponse : le contrat généré est alors passé « signé par le
    // client » (linkSignedContract s'exécute après ce constat).
    async () =>
      notifyProductionStep(
        req.payload,
        {
          clientId,
          clientName: client?.companyName ?? null,
          partnerName: partner?.displayName ?? null,
          milestone,
          awaitingCountersign: milestone === "contrat-signe" && (await awaitingCountersign(req.payload, clientId)),
        },
        partner?.email ?? null,
        { skipPartner: byThisPartner },
      ),
    (e) => req.payload.logger.error(`[mise en production] notification d'étape échouée : ${e}`),
  );
  return doc;
};

/**
 * Prévient TIM qu'une phase de test attend son Go / No-Go.
 *
 * À la création uniquement : c'est le moment où la décision est demandée. Le
 * marquage `sentAt` évite qu'un futur envoi programmé fasse doublon avec cette
 * notification immédiate.
 */
const notifyNewRequest: CollectionAfterChangeHook = async ({ doc, operation, req }) => {
  // Une mise en production n'attend pas de Go/No-Go : elle a son alerte à elle
  // (« devis à rédiger », voir notifyQuoteNeeded).
  if (operation !== "create" || doc?.journeyKey === PRODUCTION_KEY) return doc;

  const clientId = idOf(doc?.client);
  const partnerId = idOf(doc?.partner);
  const client = clientId != null
    ? await findOne<{
        companyName?: string;
        siren?: string;
        email?: string;
        totalLicences?: number;
        caPaye?: number;
      }>(req, "partner-clients", clientId)
    : null;
  const partner = partnerId != null
    ? await findOne<{ displayName?: string; societe?: string; email?: string }>(req, "partners", partnerId)
    : null;

  // La liste de contrôle vient de l'étape elle-même : si l'équipe la reformule
  // dans le modèle, l'e-mail suit — pas deux textes à tenir à jour.
  const checklist = ((doc?.steps ?? []) as RunStep[]).find((s) => s.key === "validation-admin")
    ?.detail as string | undefined;

  afterResponse(
    () =>
      notifyAdminsTestRequested(
        req.payload,
        { id: doc.id, startDate: doc.startDate, endDate: doc.endDate },
        {
          client: client ? { id: clientId ?? undefined, ...client } : null,
          partner: partner ? { id: partnerId ?? undefined, ...partner } : null,
          checklist,
        },
      ),
    (e) => req.payload.logger.error(`[parcours] alerte « phase de test demandée » échouée : ${e}`),
  );

  await markEmailSent(req, doc.id, (doc?.emails ?? []) as RunEmail[], "demande-recue");
  return doc;
};

/**
 * Onglets et champs propres à la PHASE DE TEST (session, bilan, prolongations,
 * décision, calendrier) : sans objet sur un parcours de mise en production,
 * qui n'a ni date ni séquence d'e-mails. Un parcours sans clé est un test
 * (tous ceux d'avant l'arrivée du second modèle).
 */
const isTestRun = (data?: { journeyKey?: string | null }): boolean => data?.journeyKey !== PRODUCTION_KEY;

export const JourneyRuns: CollectionConfig = {
  slug: "journey-runs",
  /**
   * « Parcours de test » et non « Phase de test » : ce sont les INSTANCES de
   * « Parcours marketing », et le nom doit dire cette parenté — comme
   * « Séquences » / « Séquences de relance ».
   *
   * « Phase de test » reste le nom de l'ÉTAPE du pipeline (statut client, motif
   * de perte, cartes du Kanban). Les deux vocabulaires cohabitent sans se
   * contredire : l'étape décrit où en est le client, le parcours décrit ce
   * qu'on lui envoie pendant ce temps.
   */
  // « Parcours clients » : la liste couvre la phase de test ET la mise en
  // production (un onglet chacune, voir JourneyRunsTabs). Pas « Parcours » seul :
  // c'est le nom des parcours d'apprentissage (Éditorial).
  labels: { singular: "Parcours client", plural: "Parcours clients" },
  admin: {
    useAsTitle: "displayName",
    defaultColumns: ["displayName", "partner", "status", "startDate", "endDate", "currentStepLabel"],
    group: "Marketing",
    description:
      "Une ligne par client et par parcours : la phase de test, puis la mise en production (devis, contrat, activation). La barre d'étapes se pilote depuis la fiche.",
    components: {
      beforeListTable: ["/modules/marketing/admin/JourneyRunsTabs#JourneyRunsTabs"],
      edit: {
        // Modal d'ajout de prolongation (montée en permanence, ouverte depuis la barre d'étapes).
        beforeDocumentControls: [],
      },
    },
  },
  disableDuplicate: true,
  // Clients et parcours suivent la même règle : le partenaire-métier gère les
  // siens, la suppression reste admin (un parcours est une trace commerciale).
  access: { ...metierOwnedAccess, delete: isAdmin },
  hooks: {
    beforeValidate: [oneOpenRunPerClient],
    beforeChange: [
      enforcePartnerField(),
      derivePartnerFromClient,
      snapshotSteps,
      defaultSessionLocation,
      guardStructuralEdits,
      guardAdminSteps,
      guardSystemSteps,
      guardDatedSteps,
      reconcileFacts,
      armAutoSteps,
      computeState,
      computeDisplayName,
    ],
    afterChange: [
      syncSessionCalendar,
      syncReviewCalendar,
      syncClientStatus,
      notifyNewRequest,
      notifyQuoteNeeded,
      startSigningOnProduction,
      notifyContractNeeded,
      notifyProductionStepHook,
      openPortalOnGo,
      lockDossierOnValidation,
      // Les rendez-vous (prise en main, bilan) en tâches dans l'historique.
      syncJourneyTasks,
    ],
  },
  fields: [
    // Barre d'étapes : l'écran principal de la fiche (valider une étape, voir
    // l'échéance de chacune). Le tableau `steps` brut reste dessous, replié.
    {
      type: "tabs",
      tabs: [
        // Premier onglet : c'est pour lui qu'on ouvre la fiche. Le reste est du
        // paramétrage qu'on consulte de temps en temps.
        {
          label: "Étapes",
          fields: [
            {
              name: "stepper",
              type: "ui",
              admin: {
                components: { Field: "/modules/marketing/admin/JourneyStepper#JourneyStepper" },
              },
            },
          ],
        },
        {
          // Phase de test : la séquence programmée. Mise en production : les
          // e-mails de signature partis au client, et le conseil de relance.
          label: "E-mails",
          fields: [
            {
              name: "emailActivity",
              type: "ui",
              admin: {
                components: {
                  Field: "/modules/marketing/admin/JourneyEmails#JourneyEmails",
                },
              },
            },
          ],
        },
        {
          label: "Session de prise en main",
          admin: { condition: isTestRun },
          description:
            "45 minutes avec le partenaire, OBLIGATOIREMENT avant le lundi de démarrage : c'est une pré-formation, pour que les équipes soient opérationnelles dès le premier jour. Ce réglage alimente l'invitation envoyée au client (début −7 jours) : un lien s'il s'agit d'une visio, une adresse si la session se tient sur site.",
          fields: [
            {
              type: "row",
              fields: [
                {
                  name: "sessionMode",
                  type: "select",
                  label: "Mode",
                  defaultValue: "visio",
                  options: [...SESSION_MODES],
                  admin: { width: "30%", description: "Au choix du partenaire, selon son client." },
                },
                {
                  name: "sessionLink",
                  type: "text",
                  label: "Lien de visio",
                  validate: (value: unknown) =>
                    !value || /^https?:\/\/\S+$/i.test(String(value))
                      ? true
                      : "Lien invalide (attendu : https://…).",
                  admin: {
                    width: "70%",
                    condition: (_, sibling) => sibling?.sessionMode !== "sur-place",
                    placeholder: "https://meet.google.com/…",
                    // Court volontairement : le diagnostic et le remède vivent
                    // désormais dans l'encart de rattrapage juste dessous, qui
                    // n'apparaît que le jour où il y a quelque chose à dire.
                    description:
                      "Créé avec l'événement d'agenda, quand le client réserve son créneau. Modifiable à la main.",
                  },
                },
                {
                  name: "sessionLocation",
                  type: "text",
                  label: "Adresse de la session",
                  admin: {
                    width: "70%",
                    condition: (_, sibling) => sibling?.sessionMode === "sur-place",
                    description: "Pré-remplie avec l'adresse du client ; modifiable (autre site, agence…).",
                  },
                },
              ],
            },
            {
              // Rattrapage d'un créneau resté sans événement d'agenda. Pleine
              // largeur, juste sous le lien de visio : c'est là que l'œil
              // cherche quand le lien manque.
              name: "sessionEventAction",
              type: "ui",
              admin: {
                components: {
                  Field: "/modules/marketing/admin/SessionEventButton#SessionEventButton",
                },
              },
            },
            {
              name: "sessionAt",
              type: "date",
              label: "Créneau retenu",
              // La règle vit ici et pas seulement dans la génération de créneaux :
              // ce champ se saisit aussi à la main, et rien n'empêcherait alors
              // de caler la formation après le démarrage.
              validate: (value: unknown, { data }: { data?: { startDate?: string } }) =>
                isSessionNotAfterStart(value as string, data?.startDate)
                  ? true
                  : "La prise en main ne peut pas avoir lieu APRÈS le démarrage du test : c'est une pré-formation, pour que les équipes soient opérationnelles dès le premier jour. Le jour du démarrage est accepté.",
              admin: {
                date: { pickerAppearance: "dayAndTime", displayFormat: "dd/MM/yyyy HH:mm" },
                description:
                  "Réservé par le client depuis son espace, ou saisi ici à la main. Au plus tard le lundi de démarrage. Enregistrer crée ou déplace l'événement dans l'agenda du partenaire (lien de visio compris), et Google prévient le client invité. Déplacer la tâche « Session de prise en main » de l'historique fait de même.",
              },
            },
            {
              // QUI sera là, déclaré par le client au moment de réserver.
              //
              // Le compte de l'espace client donne une adresse, pas une personne :
              // l'administrateur formé n'est pas forcément le contact qui a reçu
              // l'invitation. Le partenaire prépare sa session en sachant à qui il
              // s'adresse, et l'événement d'agenda invite les bonnes personnes.
              type: "collapsible",
              label: "Participants annoncés",
              admin: { initCollapsed: true },
              fields: [
                {
                  type: "row",
                  fields: [
                    { name: "attendeeFirstName", type: "text", label: "Prénom", admin: { width: "33%" } },
                    { name: "attendeeLastName", type: "text", label: "Nom", admin: { width: "33%" } },
                    {
                      name: "attendeeRole",
                      type: "text",
                      label: "Rôle dans l'entreprise",
                      admin: { width: "34%", description: "Tel que le client l'a saisi." },
                    },
                  ],
                },
                {
                  name: "attendeeEmail",
                  type: "email",
                  label: "Adresse de la personne formée",
                  admin: {
                    description:
                      "Pré-remplie avec celle de l'espace client, modifiable par le client si ce n'est pas lui qui suit la session.",
                  },
                },
                {
                  name: "sessionGuests",
                  type: "array",
                  label: "Invités supplémentaires",
                  labels: { singular: "Invité", plural: "Invités" },
                  admin: {
                    description:
                      "Ajoutés par le client. Ils reçoivent l'invitation d'agenda au même titre que la personne formée.",
                  },
                  fields: [
                    {
                      type: "row",
                      fields: [
                        { name: "email", type: "email", label: "Adresse e-mail", required: true, admin: { width: "60%" } },
                        { name: "name", type: "text", label: "Nom (facultatif)", admin: { width: "40%" } },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              // Relance de la confirmation : le partenaire anime la session,
              // c'est lui qui reçoit l'appel « je n'ai rien reçu ».
              name: "sessionInviteResend",
              type: "ui",
              admin: {
                components: {
                  Field: "/modules/marketing/admin/SessionInviteResend#SessionInviteResend",
                },
              },
            },
            {
              // Identifiant de l'événement créé chez le fournisseur : sans lui,
              // impossible de le retrouver plus tard pour le déplacer ou l'annuler.
              name: "sessionEventId",
              type: "text",
              admin: { hidden: true },
            },
          ],
        },
        {
          /**
           * Le BILAN de fin de test — un second rendez-vous, distinct de la
           * prise en main.
           *
           * Distinct et pas réutilisé : la prise en main a eu lieu, son créneau
           * est la trace de ce qui s'est passé. Écrire le bilan par-dessus
           * l'effacerait, et le générateur de créneaux s'arrête de toute façon
           * au démarrage du test — un bilan est par définition après.
           *
           * La MODALITÉ, elle, est reprise de la prise en main : même partenaire,
           * même client, même façon de se voir. Deux réglages pour la même
           * question finiraient par se contredire.
           */
          label: "Bilan de fin de test",
          admin: { condition: isTestRun },
          description:
            "Réservé par le client depuis son espace, dans les derniers jours du test. Se tient comme la prise en main (visio ou sur place).",
          fields: [
            {
              name: "reviewAt",
              type: "date",
              label: "Créneau retenu",
              admin: {
                date: { pickerAppearance: "dayAndTime", displayFormat: "dd/MM/yyyy HH:mm" },
                description:
                  "Enregistrer crée ou déplace l'événement dans l'agenda du partenaire (même lien de visio), et Google prévient le client invité. Déplacer la tâche « Bilan de fin de test » de l'historique fait de même.",
              },
            },
            {
              name: "reviewLink",
              type: "text",
              label: "Lien de visio",
              admin: {
                description: "Créé avec l'événement d'agenda. À remplir à la main seulement si aucun agenda n'est connecté.",
              },
            },
            { name: "reviewEventId", type: "text", admin: { hidden: true } },
          ],
        },
        {
          label: "Prolongations",
          admin: { condition: isTestRun },
          description:
            "Durée libre. Chaque prolongation décale la date de fin et reste tracée (qui, quand, pourquoi).",
          fields: [
            {
              name: "extensions",
              type: "array",
              label: false,
              labels: { singular: "Prolongation", plural: "Prolongations" },
              fields: [
                {
                  type: "row",
                  fields: [
                    {
                      name: "days",
                      type: "number",
                      label: "Jours ajoutés",
                      required: true,
                      min: 1,
                      admin: { width: "30%", description: "14 = 2 semaines (la fin reste un lundi)." },
                    },
                    {
                      name: "at",
                      type: "date",
                      label: "Décidée le",
                      admin: {
                        width: "30%",
                        date: { pickerAppearance: "dayOnly", displayFormat: "dd/MM/yyyy" },
                      },
                    },
                    { name: "reason", type: "text", label: "Motif", admin: { width: "40%" } },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: "Décision",
          admin: { condition: isTestRun },
          fields: [
            {
              type: "row",
              fields: [
                {
                  name: "decision",
                  type: "select",
                  label: "Décision du client",
                  options: [...RUN_DECISIONS],
                  admin: { width: "50%" },
                },
                {
                  name: "decisionAt",
                  type: "date",
                  label: "Décidée le",
                  admin: {
                    width: "50%",
                    date: { pickerAppearance: "dayOnly", displayFormat: "dd/MM/yyyy" },
                  },
                },
              ],
            },
            {
              name: "lostReason",
              type: "textarea",
              label: "Motif de perte",
              admin: {
                condition: (data) => data?.decision === "abandon" || data?.status === "perdu",
                description: "Ce qui a manqué. Alimente l'analyse des tests perdus.",
              },
            },
          ],
        },
        {
          label: "Réponses du client",
          description:
            "Quand le client répond à un e-mail du parcours, sa réponse ouvre un ticket rattaché ici — au lieu de se perdre dans la boîte support. Ouvrez le ticket pour lui répondre.",
          fields: [
            {
              name: "tickets",
              type: "join",
              collection: "tickets",
              on: "journeyRun",
              label: "Échanges",
              admin: { defaultColumns: ["number", "subject", "status", "createdAt"] },
            },
          ],
        },
        {
          label: "Correction manuelle",
          description:
            "Copie des étapes du modèle, figée au démarrage. Réservée aux corrections : l'usage normal passe par l'onglet « Étapes ».",
          // Réservé à TIM : on y modifie la STRUCTURE du parcours (intitulés,
          // ancrages, ordre), pas son avancement.
          //
          // ⚠ PAS de `admin.condition` ici. Une condition d'onglet se propage
          // aux champs enfants (iterateFields : `passesCondition && parent`), et
          // un TABLEAU dont la condition échoue est court-circuité : son état
          // conserve la valeur mais PLUS AUCUNE ligne `steps.N.*`. Or la barre
          // d'étapes lit et écrit exactement ces chemins — la masquer ainsi la
          // vidait pour les partenaires.
          // Le masquage se fait donc côté écran (AdminOnlyTabs), et la règle qui
          // compte vit dans `guardStructuralEdits`, côté serveur.
          fields: [
            {
              name: "steps",
              type: "array",
              label: false,
              labels: { singular: "Étape", plural: "Étapes" },
              admin: {
                initCollapsed: true,
                components: {
                  RowLabel: "/modules/marketing/admin/JourneyStepRowLabel#JourneyStepRowLabel",
                },
              },
              fields: [
                {
                  type: "row",
                  fields: [
                    { name: "key", type: "text", label: "Clé", required: true, admin: { width: "35%" } },
                    { name: "label", type: "text", label: "Intitulé", required: true, admin: { width: "65%" } },
                  ],
                },
                {
                  type: "row",
                  fields: [
                    {
                      name: "state",
                      type: "select",
                      label: "État",
                      defaultValue: "a-faire",
                      options: [...STEP_STATES],
                      admin: { width: "34%" },
                    },
                    {
                      // Échéance de la validation automatique. Passée cette
                      // date, l'étape compte comme faite sans autre écriture.
                      name: "autoAt",
                      type: "date",
                      label: "Validation automatique le",
                      admin: {
                        width: "33%",
                        date: { pickerAppearance: "dayAndTime", displayFormat: "dd/MM/yyyy HH:mm" },
                        condition: (_, s) => s?.state === "auto",
                      },
                    },
                    {
                      name: "autoValidate",
                      type: "checkbox",
                      label: "Se valide automatiquement",
                      admin: { hidden: true },
                    },
                    {
                      name: "actor",
                      type: "select",
                      label: "Qui agit",
                      options: [...JOURNEY_ACTORS],
                      admin: { width: "33%" },
                    },
                    {
                      name: "phase",
                      type: "select",
                      label: "Bloc",
                      options: [...JOURNEY_PHASES],
                      admin: { width: "33%" },
                    },
                  ],
                },
                { name: "detail", type: "textarea", label: "Détail" },
                {
                  type: "row",
                  fields: [
                    {
                      name: "anchor",
                      type: "select",
                      label: "Échéance",
                      defaultValue: "aucun",
                      options: [...JOURNEY_ANCHORS],
                      admin: { width: "50%" },
                    },
                    {
                      name: "offsetDays",
                      type: "number",
                      label: "Décalage (jours)",
                      defaultValue: 0,
                      admin: { width: "50%" },
                    },
                  ],
                },
                {
                  type: "row",
                  fields: [
                    {
                      name: "doneAt",
                      type: "date",
                      label: "Validée le",
                      admin: {
                        width: "50%",
                        date: { pickerAppearance: "dayOnly", displayFormat: "dd/MM/yyyy" },
                      },
                    },
                    {
                      name: "doneBy",
                      type: "relationship",
                      relationTo: "users",
                      label: "Par",
                      admin: { width: "50%", allowCreate: false, allowEdit: false },
                    },
                  ],
                },
                { name: "note", type: "textarea", label: "Note" },
                {
                  /**
                   * Date à laquelle le partenaire a été prévenu que cette étape
                   * l'attendait.
                   *
                   * Le cron passe toutes les heures : sans cette marque, la même
                   * alerte repartirait à chaque passage tant que l'étape n'est
                   * pas validée. Elle ne dit rien de l'étape elle-même — la
                   * vider fait simplement repartir l'annonce.
                   */
                  name: "notifiedAt",
                  type: "date",
                  label: "Partenaire prévenu le",
                  admin: {
                    readOnly: true,
                    date: { pickerAppearance: "dayAndTime", displayFormat: "dd/MM/yyyy HH:mm" },
                    description: "Posé par l'envoi de l'alerte. Vider pour la faire repartir.",
                  },
                },
              ],
            },
            {
              name: "emails",
              type: "array",
              label: false,
              labels: { singular: "Envoi", plural: "Envois" },
              admin: {
                // La liste éditable vit au-dessus ; ce tableau reste pour les
                // corrections fines et la traçabilité.
                initCollapsed: true,
                components: {
                  RowLabel: "/modules/marketing/admin/JourneyEmailRowLabel#JourneyEmailRowLabel",
                },
              },
              fields: [
                {
                  type: "row",
                  fields: [
                    { name: "key", type: "text", label: "Clé", admin: { width: "35%" } },
                    { name: "subject", type: "text", label: "Objet", admin: { width: "65%" } },
                  ],
                },
                {
                  type: "row",
                  fields: [
                    {
                      name: "scheduledAt",
                      type: "date",
                      label: "Envoi prévu le",
                      admin: {
                        width: "50%",
                        date: { pickerAppearance: "dayAndTime", displayFormat: "dd/MM/yyyy HH:mm" },
                      },
                    },
                    {
                      name: "sendHour",
                      type: "text",
                      admin: { width: "25%", readOnly: true, description: "Heure d'envoi (Paris)." },
                    },
                    {
                      name: "overridden",
                      type: "checkbox",
                      label: "Date fixée à la main",
                      admin: {
                        width: "25%",
                        description: "Cochée, la date ne suit plus le calendrier.",
                      },
                    },
                  ],
                },
                {
                  name: "sentAt",
                  type: "date",
                  label: "Envoyé le",
                  admin: {
                    readOnly: true,
                    date: { pickerAppearance: "dayAndTime", displayFormat: "dd/MM/yyyy HH:mm" },
                    description: "Renseigné à l'envoi. Un e-mail déjà parti ne repart pas.",
                  },
                },
                {
                  type: "row",
                  fields: [
                    { name: "audience", type: "text", admin: { width: "25%", readOnly: true } },
                    { name: "anchor", type: "text", admin: { width: "25%", readOnly: true } },
                    { name: "offsetDays", type: "number", admin: { width: "25%", readOnly: true } },
                    { name: "stepKey", type: "text", admin: { width: "25%", readOnly: true } },
                  ],
                },
                { name: "trigger", type: "text", admin: { readOnly: true } },
                { name: "detail", type: "textarea", admin: { readOnly: true } },
              ],
            },
          ],
        },
      ],
    },

    // Masque « Correction manuelle » aux non-admins. Monté HORS des onglets :
    // Payload ne rend que le panneau actif, un composant placé dans un onglet ne
    // serait donc pas toujours là pour faire son travail.
    {
      name: "tabGuard",
      type: "ui",
      admin: {
        components: { Field: "/modules/marketing/admin/AdminOnlyTabs#AdminOnlyTabs" },
      },
    },

    // ─── Barre latérale ───────────────────────────────────────────────────────
    {
      name: "status",
      type: "select",
      label: "Statut",
      defaultValue: "preparation",
      index: true,
      options: RUN_STATUS_OPTIONS,
      admin: {
        position: "sidebar",
        description:
          "Dérivé des étapes. « Perdu » et « Annulé » se posent à la main et ne sont plus recalculés.",
        components: { Cell: "/modules/marketing/admin/RunStatusCell#RunStatusCell" },
      },
    },
    /**
     * La réponse du client à « Comment ça se passe ? », renvoyée dans le
     * parcours.
     *
     * En barre latérale et non dans un onglet : c'est un fait qu'on veut voir en
     * ouvrant la fiche, pas une donnée qu'on va chercher. Une mauvaise note se
     * rappelle le jour même — la découvrir au bilan, c'est la découvrir trop
     * tard.
     *
     * En lecture seule : elle vient du client. La corriger à sa place en ferait
     * notre avis sur notre propre travail.
     */
    {
      name: "satisfaction",
      type: "number",
      label: "Satisfaction du client",
      min: 1,
      max: 5,
      admin: {
        position: "sidebar",
        readOnly: true,
        components: {
          Field: "/modules/marketing/admin/SatisfactionBox#SatisfactionBox",
        },
      },
    },
    {
      name: "satisfactionAt",
      type: "date",
      label: "Répondu le",
      admin: { position: "sidebar", readOnly: true, hidden: true },
    },
    {
      name: "satisfactionComment",
      type: "textarea",
      label: "Ce que le client a ajouté",
      admin: { position: "sidebar", readOnly: true, hidden: true },
    },
    { name: "notes", type: "textarea", label: "Notes internes", admin: { position: "sidebar" } },

    // ─── Identité et calendrier, en barre latérale ───────────────────────────
    // Ces champs se consultent (« quel client ? quelles dates ? ») bien plus
    // qu'ils ne se modifient : les laisser en pleine largeur repoussait la
    // barre d'étapes — le seul écran qu'on ouvre vraiment cette fiche pour voir.
    {
      name: "client",
      type: "relationship",
      relationTo: "partner-clients",
      label: "Client",
      required: true,
      index: true,
      admin: { position: "sidebar", allowCreate: false },
      // Pré-rempli quand on arrive depuis la fiche client
      // (« Démarrer une phase de test » → ?client=<id>).
      defaultValue: ({ req }) => req?.searchParams?.get?.("client") || undefined,
    },
    {
      // Collé sous le champ Client : c'est en lisant le nom qu'on décide d'aller
      // voir la fiche, et l'aller-retour est constant pendant un parcours.
      name: "openClientLink",
      type: "ui",
      admin: {
        position: "sidebar",
        components: { Field: "/modules/marketing/admin/OpenClientLink#OpenClientLink" },
      },
    },
    {
      name: "journey",
      type: "relationship",
      relationTo: "marketing-journeys",
      label: "Parcours",
      required: true,
      admin: {
        position: "sidebar",
        allowCreate: false,
        allowEdit: false,
        description: "Le modèle suivi. Les étapes sont copiées à la création.",
      },
      // Un seul parcours actif aujourd'hui : on le pré-sélectionne pour que
      // « démarrer une phase de test » ne demande qu'une date.
      defaultValue: async ({ req }) => {
        try {
          const res = await req.payload.find({
            collection: "marketing-journeys",
            where: { key: { equals: PHASE_DE_TEST_KEY }, active: { equals: true } },
            limit: 1,
            depth: 0,
            overrideAccess: true,
            req,
          });
          return res.docs[0]?.id;
        } catch {
          return undefined;
        }
      },
    },
    {
      name: "partner",
      type: "relationship",
      relationTo: "partners",
      label: "Partenaire",
      index: true,
      // Déduit du client (derivePartnerFromClient) et verrouillé côté UI pour
      // les non-admins — même posture anti-usurpation que PartnerClients.
      access: { create: adminOnlyField, update: adminOnlyField },
      admin: {
        position: "sidebar",
        readOnly: true,
        allowCreate: false,
        allowEdit: false,
        description: "Repris automatiquement du client.",
      },
    },
    {
      name: "startDate",
      type: "date",
      label: "Démarrage du test",
      index: true,
      // Contrainte métier : les phases de test démarrent un LUNDI (la séquence
      // d'e-mails et les relevés sont calés sur un rythme hebdomadaire).
      validate: (value: unknown) =>
        !value || isMonday(value as string) ? true : "Le démarrage doit être un lundi.",
      admin: {
        position: "sidebar",
        condition: isTestRun,
        date: { pickerAppearance: "dayOnly", displayFormat: "dd/MM/yyyy" },
        description: "Un lundi uniquement.",
      },
    },
    {
      name: "durationWeeks",
      type: "number",
      label: "Durée (semaines)",
      defaultValue: DEFAULT_DURATION_WEEKS,
      min: 1,
      admin: { position: "sidebar", condition: isTestRun, description: "4 = lundi → lundi." },
    },
    {
      name: "endDate",
      type: "date",
      label: "Fin du test",
      admin: {
        position: "sidebar",
        condition: isTestRun,
        readOnly: true,
        date: { pickerAppearance: "dayOnly", displayFormat: "dd/MM/yyyy" },
        description: "Calculée.",
      },
    },

    // ─── Champs dérivés (stockés pour les colonnes, le tri et les alertes) ────
    { name: "displayName", type: "text", admin: { hidden: true } },
    /**
     * Clé du modèle (« phase-de-test », « mise-en-production »), recopiée du
     * parcours lié par snapshotSteps. Stockée pour filtrer sans jointure : la
     * frise de l'espace client, les cartes de l'accueil et les envois du test
     * ne regardent que les phases de test.
     */
    { name: "journeyKey", type: "text", index: true, admin: { hidden: true } },
    {
      // Canal de passage : les autres modules y déposent les clés d'étapes à
      // armer (« compte-espace-client », « dossier-demarrage »…). Vidé par
      // armAutoSteps avant écriture — jamais persisté.
      name: "autoSteps",
      type: "json",
      virtual: true,
      admin: { hidden: true },
    },
    // Canal inverse : les étapes à remettre « à faire » (voir disarmStep).
    { name: "resetSteps", type: "json", virtual: true, admin: { hidden: true } },
    { name: "stepsTotal", type: "number", admin: { hidden: true } },
    { name: "stepsDone", type: "number", admin: { hidden: true } },
    { name: "progressPct", type: "number", admin: { hidden: true } },
    { name: "currentStepKey", type: "text", admin: { hidden: true } },
    {
      name: "currentStepLabel",
      type: "text",
      label: "Étape en cours",
      admin: {
        // Colonne de liste utile, mais sans champ dans le formulaire (la barre
        // d'étapes le dit mieux) : un composant vide remplace le champ.
        components: { Field: "/modules/partner/admin/HiddenControl#HiddenControl" },
      },
    },
  ],
};
