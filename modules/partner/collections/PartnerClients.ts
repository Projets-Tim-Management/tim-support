import type {
  CollectionAfterChangeHook,
  Condition,
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  CollectionConfig,
  Field,
  FieldHook,
} from "payload";

import {
  adminOnlyField,
  adminOnlyFieldRead,
  hasAdminRole,
  isAdmin,
  metierOwnedAccess,
  partnerIdOf,
} from "@/core/access";
import { documentsField } from "@/core/fields/documents";
import { PROVENANCE_OPTIONS } from "@/core/lib/channels";
import { stampDocuments } from "@/core/hooks/documents";
import { enforcePartnerField } from "@/core/hooks/enforcePartner";
import { validatePhone } from "@/core/lib/validators";
import { enrollSequence } from "@/modules/marketing/hooks/enrollSequence";
import { requireTestSchedule } from "@/modules/marketing/hooks/requireTestSchedule";
import { armAutoStep, disarmStep } from "@/modules/marketing/lib/auto-steps";
import { ONBOARDING_STATUS_OPTIONS } from "@/modules/marketing/lib/onboarding";
import {
  CLIENT_STATUS_OPTIONS,
  CLIENT_STATUS_RANK,
  DEFAULT_CLIENT_STATUS,
  hasContractPhase,
  isNewSignature,
  isPipelineStatus,
  needsEndDate,
} from "@/modules/partner/lib/clientStatus";
import { linkSignedContract, publishedBefore, rememberPublishedDocs } from "@/modules/partner/lib/contract-lifecycle";
import { round2 } from "@/modules/partner/lib/format";
import { requireContractStart } from "@/modules/partner/hooks/requireContractStart";
import { requireLossReason } from "@/modules/partner/hooks/requireLossReason";
import { LOSS_REASON_OPTIONS, needsLossReason } from "@/modules/partner/lib/lossReason";
import { journalEntries, logActivity } from "@/modules/partner/lib/journal";
import { ensureSigningAccess } from "@/modules/partner/lib/signing-access";
import { afterResponse } from "@/core/lib/after-response";
import { notifyClientWon } from "@/modules/marketing/lib/notify";
import { sendDocumentNotice } from "@/modules/partner/lib/document-notice";
import type { SignableKind } from "@/modules/partner/lib/e-signature";
import { startProductionJourney } from "@/modules/marketing/lib/production";
import { openTraining } from "@/modules/training/lib/open";
import { signingStarted, signingSteps, stampDocumentDates } from "@/modules/partner/lib/signing";
import { LEGAL_FORMS } from "@/modules/partner/lib/legal-forms";
import { isNafCode, NAF_SOURCES } from "@/modules/partner/lib/naf";
import { setNaf } from "@/modules/partner/hooks/setNaf";
import { ENGAGEMENT_OPTIONS } from "@/modules/partner/lib/contract-vars";
import { pennylaneStampFor } from "@/modules/partner/lib/billing-check";
import { BILLING_PERIOD_OPTIONS } from "@/modules/partner/lib/billing-period";
import { buildHistoryEntry, nextHistory, type HistoryEntry } from "@/modules/partner/lib/history";
import { peekPennylane } from "@/modules/partner/lib/pennylane";
import { billingPeriodMonths } from "@/modules/partner/lib/billing-period";
import { nextLicenceMoves, type LicenceMoveDay } from "@/modules/partner/lib/regularisation";
import { BILLING_LINES, isBillableClient, LICENCE_BASE_PRICES, MODULES, PRESTATIONS } from "@/modules/partner/lib/pricing";
import { geocodeClient } from "@/core/hooks/geocodeClient";
import { setPhoneDigits } from "@/core/hooks/phoneDigits";
import { sendGa4Steps } from "@/modules/analytics/lib/ga4-hook";
import { refreshPotentialOnStatus } from "@/modules/dev/hooks/potential";
import { HEARD_FROM } from "@/modules/booking/lib/heard-from";

/**
 * Opportunités — les entreprises BTP qu'un partenaire a amenées à Tim, du
 * prospect au client actif (le slug reste `partner-clients`).
 *
 * Pour chaque profil : une QUANTITÉ + un PRIX UNITAIRE (€ HT, pré-rempli avec
 * le prix de base mais modifiable — tarif négocié). Le CA se calcule dessus
 * (barème PDF 2026 : Σ qté × prix, puis remise volume) — voir lib/pricing.ts.
 * La commission du partenaire (CA payé HT × son taux) est calculée sur la fiche
 * partenaire (où le taux est connu) pour éviter toute désynchronisation.
 */

/**
 * Onglet réservé à TIM : le partenaire-métier voit la fiche de SON client, pas
 * le pilotage produit. La barrière réelle est l'access control du champ (et de
 * la collection `developments`) ; la condition évite d'afficher un onglet vide.
 */
const adminOnlyTab: Condition = (_data, _siblingData, { user }) => hasAdminRole(user);

/**
 * L'adresse e-mail devient obligatoire à la phase de test : l'espace client,
 * les accès, les factures en ont besoin. Avant, un lead sans adresse valide
 * doit pouvoir vivre dans le Kanban — c'est le téléphone qui sert.
 */
const requireEmailFromTest: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const status = (data?.clientStatus ?? originalDoc?.clientStatus) as string | undefined;
  const email = String(data?.email ?? originalDoc?.email ?? "").trim();
  const draft = data?._status === "draft";
  if (!draft && email === "" && (status === "en-test" || status === "en-signature" || hasContractPhase(status))) {
    throw new Error("L'adresse e-mail est obligatoire à partir de la phase de test (espace client, accès, factures).");
  }
  return data;
};

/** Une réserve d'entrée disparaît dès que son champ est renseigné. */
const clearIntakeIssues: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const issues = (data?.intakeIssues ?? originalDoc?.intakeIssues) as { field?: string }[] | null | undefined;
  if (!issues?.length) return data;
  const value = (f: string) => String((data?.[f] ?? originalDoc?.[f]) ?? "").trim();
  const kept = issues.filter((i) => !(i.field && value(i.field) !== ""));
  return kept.length === issues.length ? data : { ...data, intakeIssues: kept };
};

/** Recalcule les totaux CA + l'historique mensuel à chaque enregistrement. */
const computeCA: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  // Repli sur originalDoc si `licences` absent d'une mise à jour partielle
  // (sinon le CA serait remis à zéro en éditant un autre champ).
  const lic = (data?.licences ?? originalDoc?.licences ?? {}) as Record<string, number | undefined>;

  // Taux de commission du partenaire lié (figé dans chaque période d'historique).
  const pref = (data?.partner ?? originalDoc?.partner) as unknown;
  const partnerId = pref && typeof pref === "object" ? (pref as { id?: unknown }).id : pref;
  let commissionRate = 0;
  const db = req?.payload?.db as { findOne?: (a: unknown) => Promise<Record<string, unknown> | null> } | undefined;
  if (partnerId != null && db?.findOne) {
    try {
      const partner = await db.findOne({ collection: "partners", where: { id: { equals: partnerId } }, req });
      if (typeof partner?.commissionRate === "number") commissionRate = partner.commissionRate;
    } catch {
      /* taux indisponible → 0 */
    }
  }

  // Une seule façon de calculer une ligne (lib/history.ts) : la validation
  // mensuelle écrit la même, par un autre chemin.
  const billingPeriod = (data?.billingPeriod ?? originalDoc?.billingPeriod) as string | null;
  const { totalLicences, caHT, caBrut, annual, commission, detail, suggestedDiscountPct } = buildHistoryEntry(lic, commissionRate, billingPeriod);

  /**
   * Historique mensuel — règles dans modules/partner/lib/history.ts : rien tant
   * que l'affaire n'est pas gagnée (les licences sont un devis), une ligne par
   * mois à partir du démarrage de la facturation, jamais avant.
   *
   * Le démarrage, c'est l'abonnement Pennylane dès qu'on le connaît (tampon en
   * cache, jamais d'attente à l'enregistrement), sinon la date de contrat.
   */
  const snap = peekPennylane();
  const clientStatus = (data?.clientStatus ?? originalDoc?.clientStatus) as string | null;
  const facts = {
    id: originalDoc?.id ?? "—",
    name: String(data?.companyName ?? originalDoc?.companyName ?? ""),
    siren: (data?.siren ?? originalDoc?.siren) as string | null,
    raisonSociale: (data?.raisonSociale ?? originalDoc?.raisonSociale) as string | null,
    clientStatus,
    paymentMethod: (data?.paymentMethod ?? originalDoc?.paymentMethod) as string | null,
    paymentTerms: (data?.paymentTerms ?? originalDoc?.paymentTerms) as string | null,
    billingPeriod,
    licences: lic,
  };
  const prev = ((Array.isArray(data?.history) ? data.history : originalDoc?.history) ?? []) as HistoryEntry[];
  const stamp = snap ? pennylaneStampFor(facts, snap) : undefined;
  const lastStamp = prev[prev.length - 1]?.pennylane;
  const contractStart = (data?.contractStartDate ?? originalDoc?.contractStartDate) as string | null | undefined;
  const billingStart = stamp?.start ?? lastStamp?.start ?? contractStart ?? null;

  const cleanHistory = nextHistory(prev, {
    clientStatus,
    billingStart,
    now: new Date(),
    entry: { totalLicences, caHT, ...(annual ? { annual } : {}), commission, commissionRate, detail },
    stamp,
    freshStamp: Boolean(snap),
  });

  // Mouvements de licences (client gagné) : la date de chaque changement de
  // quantité, d'où se calcule la régularisation d'un client facturé au
  // trimestre (lib/regularisation.ts). Un mois d'historique ne suffit pas :
  // il ne garde que le dernier état du mois, ni le jour ni le plus haut.
  const movesIn = data?.licenceMoves ?? originalDoc?.licenceMoves;
  const licenceMoves =
    clientStatus === "actif" && originalDoc?.licences
      ? nextLicenceMoves(Array.isArray(movesIn) ? (movesIn as LicenceMoveDay[]) : [], originalDoc.licences as Record<string, number | undefined>, lic, new Date())
      : undefined;

  // Le partenaire fixe les prix → le CA HT est Σ(qté × prix), sans remise volume appliquée ; payé à l'année, −10 %
  // sur le tout (`caBrut` : avant, `caPaye` : ce qui est payé). `discountPct` reste stocké à titre indicatif.
  return { ...data, totalLicences, caBrut, caPaye: caHT, discountPct: suggestedDiscountPct, history: cleanHistory, ...(licenceMoves && { licenceMoves }) };
};

/**
 * Rang de tri du statut : « actif » d'abord (clients payants), puis le pipeline
 * vivant (en test, en cours, prospect), puis les fins de contrat (résilié,
 * archivé). `client_status` est un enum Postgres trié par ordre de déclaration :
 * on ne peut donc PAS obtenir « actifs en premier » par un tri direct sur l'enum.
 * On stocke un rang numérique dédié (voir CLIENT_STATUSES), utilisé comme tri par
 * défaut de la liste et par l'onglet « Tous » (PartnerClientsStatusTabs).
 *
 * Les rangs sont décimaux quand il le faut (« en-test » = 0.5, colonne `numeric`) :
 * insérer un statut sans renuméroter l'échelle. Les rangs déjà STOCKÉS ne sont
 * recalculés qu'au prochain enregistrement de chaque client — décaler l'échelle
 * aurait mal trié toutes les fiches non ré-enregistrées.
 */
const setStatusRank: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const status = (data?.clientStatus ?? originalDoc?.clientStatus ?? DEFAULT_CLIENT_STATUS) as string;
  return { ...data, statusRank: CLIENT_STATUS_RANK[status] ?? 9 };
};

/**
 * Commission mensuelle du partenaire SUR CE CLIENT, calculée à la lecture :
 * CA payé HT × taux de la fiche partenaire, et 0 tant que le client n'est pas
 * **Actif** (voir `isBillableClient`) — même règle partout, donc la somme de la
 * colonne égale bien la tuile « Commission / mois ».
 *
 * Lecture du taux via `payload.db` (comme computeCA) et NON via `payload.find` :
 * lire une fiche partenaire par l'API peuplerait son champ `join` clients, qui
 * relancerait ce hook sur chaque client → boucle. Le taux est mémoïsé par requête
 * dans `req.context` : un seul aller-retour pour tout un tableau.
 */
const computeCommissionMonthly: FieldHook = async ({ data, req, siblingData }) => {
  const doc = (siblingData ?? data ?? {}) as {
    caPaye?: number;
    clientStatus?: string;
    contractStartDate?: string | null;
    partner?: unknown;
  };
  const caPaye = Number(doc.caPaye ?? 0);
  if (!caPaye || !isBillableClient(doc)) return 0;

  const ref = doc.partner;
  const partnerId = ref && typeof ref === "object" ? (ref as { id?: unknown }).id : ref;
  if (partnerId == null) return 0;

  const ctx = req?.context as { partnerRates?: Map<string, number> } | undefined;
  if (ctx && !ctx.partnerRates) ctx.partnerRates = new Map();
  const cache = ctx?.partnerRates;
  const key = String(partnerId);
  const cached = cache?.get(key);
  if (cached !== undefined) return round2((caPaye * cached) / 100);

  let rate = 0;
  const db = req?.payload?.db as
    | { findOne?: (a: unknown) => Promise<Record<string, unknown> | null> }
    | undefined;
  if (db?.findOne) {
    try {
      const partner = await db.findOne({
        collection: "partners",
        where: { id: { equals: partnerId } },
        req,
      });
      if (typeof partner?.commissionRate === "number") rate = partner.commissionRate;
    } catch {
      /* taux indisponible → 0 */
    }
  }
  cache?.set(key, rate);
  return round2((caPaye * rate) / 100);
};

/**
 * Un client se supprime AVEC tout ce qui n'existe que par lui.
 *
 * Ces collections portent un champ `client` REQUIS (colonne `client_id`
 * NOT NULL) dont la clé étrangère est `ON DELETE SET NULL` : supprimer le
 * client sans les avoir vidées fait échouer Postgres (SET NULL sur une colonne
 * NOT NULL → 500). Seuls les contacts étaient nettoyés, parce qu'ils étaient
 * seuls à exister quand la règle a été écrite ; les huit autres sont arrivées
 * depuis, et chacune rendait la suppression impossible sans dire pourquoi.
 *
 * Les contrats et les preuves de signature partent aussi : ils n'ont pas de
 * sens sans leur client. Les PDF signés, eux, restent dans la médiathèque.
 *
 * L'ORDRE compte : un accès de test référence un salarié du dossier, on vide
 * donc les accès avant les salariés. Le reste est indépendant.
 *
 * Ce qui n'est PAS supprimé : les tickets. Leur lien vers la phase de test est
 * facultatif, il passe à NULL — un échange avec le support est une trace qui
 * survit au client, comme une facture survit à celui qui l'a payée.
 *
 * `req` transmis = même transaction (tout part, ou rien) ; `overrideAccess` car
 * c'est un nettoyage d'intégrité, pas une action d'utilisateur.
 */
const CLIENT_CHILDREN = [
  "client-activities",
  "client-employees",
  "client-sites",
  "client-vehicles",
  "client-machines",
  "client-portal-accounts",
  "journey-runs",
  // Ce que GA4 a reçu de cette opportunité : sans elle, plus rien à envoyer.
  "ga4-sends",
  "client-contacts",
  "client-contracts",
  "electronic-signatures",
  // Séances, puis journées, puis la formation : l'ordre des dépendances.
  "training-sessions",
  "training-days",
  "trainings",
] as const;

const deleteClientChildren: CollectionBeforeDeleteHook = async ({ req, id }) => {
  for (const collection of CLIENT_CHILDREN) {
    const { docs, errors } = await req.payload.delete({
      collection,
      where: { client: { equals: id } },
      overrideAccess: true,
      req,
    });

    // Une suppression en lot NE LÈVE PAS : Payload collecte les échecs. Sans ce
    // relais, une ligne récalcitrante ferait échouer la suppression du client
    // plus loin, avec l'erreur Postgres pour seule explication — exactement ce
    // qu'on est en train de corriger. On la nomme tout de suite.
    if (errors?.length) {
      throw new Error(
        `Suppression impossible : ${errors.length} ${collection} n'ont pas pu être supprimés ` +
          `(${errors[0]?.message ?? "raison inconnue"}).`,
      );
    }

    // Tracé : la cascade emporte des données irrécupérables (phase de test,
    // dossier de démarrage, accès). Savoir ce qui est parti est le minimum.
    if (docs.length) {
      req.payload.logger.info(
        `[client ${id}] suppression en cascade : ${docs.length} × ${collection}.`,
      );
    }
  }
};

/**
 * Deux étapes du parcours se constatent ICI, sur la fiche client — et nulle part
 * ailleurs : le dossier de démarrage passé à « Transmis » et la date de
 * signature du contrat.
 *
 * C'est le principe posé pour tout le parcours : une étape se coche par le
 * GESTE qui la réalise, jamais par une case à part. Sans ce hook, l'admin qui
 * enregistre la signature devrait encore aller cocher « Contrat signé » dans la
 * phase de test — deux endroits pour un seul fait, donc tôt ou tard deux
 * versions de la vérité.
 *
 * Seule la TRANSITION compte : on n'arme que si le champ vient de changer, pour
 * qu'un simple réenregistrement de la fiche ne relance rien.
 */
/**
 * Journal automatique : chaque fait marquant laisse une ligne dans l'historique
 * de l'opportunité (voir journalEntries pour ce qui compte comme un fait).
 *
 * `void` volontaire ? Non : on attend, pour que la trace parte dans la MÊME
 * transaction que le changement. Une trace qui survit à un enregistrement annulé
 * raconterait quelque chose qui n'a pas eu lieu.
 */
const writeJournal: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  for (const entry of journalEntries(doc, previousDoc, operation)) {
    await logActivity(req.payload, { client: doc.id, ...entry, req });
  }
  return doc;
};

const armJourneySteps: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  if (doc?.onboardingStatus === "transmis" && previousDoc?.onboardingStatus !== "transmis") {
    await armAutoStep(req.payload, doc.id, "dossier-demarrage", req);
  }
  // Dossier passé à « Validé » depuis la fiche : l'étape du parcours suit, pour
  // qu'il n'existe jamais deux vérités sur le même fait.
  if (doc?.onboardingStatus === "valide" && previousDoc?.onboardingStatus !== "valide") {
    await armAutoStep(req.payload, doc.id, "validation-dossier", req);
  }
  // Signature (onglet « Signature ») → étapes du parcours « Mise en
  // production ». Chaque étape qui DEVIENT acquise sur la fiche est armée ; une
  // étape redevenue « à faire » (« Fait par e-mail » annulé) est désarmée.
  const before = new Map(signingSteps(previousDoc ?? {}).map((s) => [s.key, s.done]));
  for (const step of signingSteps(doc ?? {})) {
    if (step.done && !before.get(step.key)) await armAutoStep(req.payload, doc.id, step.key, req);
    if (!step.done && before.get(step.key)) await disarmStep(req.payload, doc.id, step.key, req);
  }
  return doc;
};

/**
 * Canal « envoyer l'accès maintenant ? », posé par le modal « Affaire gagnée ».
 *
 * Champ virtuel : il n'est jamais stocké. Lu ici, avant l'écriture, puis
 * transmis par le contexte de la requête à `openSigningAccess`, qui agit une
 * fois la fiche enregistrée.
 */
const SEND_INVITE = "sendPortalInvite";

/**
 * Canal « Formation incluse », posé par le modal « En signature » : ouvre le
 * parcours « Formation » une fois la fiche enregistrée (voir openTrainingOnRequest).
 * Même mécanique que l'invitation : champ virtuel, relayé par le contexte.
 */
const OPEN_TRAINING = "openTraining";

/**
 * Process de signature : pose les dates des documents qui arrivent, et la date
 * de démarrage au passage en « Gagnée » (voir lib/signing).
 */
const stampSigning: CollectionBeforeChangeHook = ({ data, originalDoc, req }) => {
  if (!data) return data;
  const ctx = req.context as Record<string, unknown>;
  const next: Record<string, unknown> = { ...data };
  if (SEND_INVITE in next) {
    ctx[SEND_INVITE] = next[SEND_INVITE] === true;
    delete next[SEND_INVITE];
  }
  if (OPEN_TRAINING in next) {
    ctx[OPEN_TRAINING] = next[OPEN_TRAINING] === true;
    delete next[OPEN_TRAINING];
  }

  const now = new Date().toISOString();
  Object.assign(next, stampDocumentDates(next, originalDoc, now));

  // Le process démarre au passage « En signature » (ou, pour une affaire
  // passée directement « Gagnée », à ce moment-là) ; jamais réécrit ensuite.
  const status = next.clientStatus ?? originalDoc?.clientStatus;
  const entered =
    (status === "en-signature" || status === "actif") && originalDoc?.clientStatus !== status;
  if (entered && !(next.signingStartedAt ?? originalDoc?.signingStartedAt)) {
    next.signingStartedAt = now;
  }
  // Posée par le serveur, jamais effacée par un formulaire. La fiche ouverte
  // avant le passage « En signature » garde `signingStartedAt` vide dans son
  // état ; le réenregistrer renvoyait ce vide et EFFAÇAIT la date — le process
  // de signature redevenait « non lancé » (SBTP, 11/12/2026 : posée à 08:23:57,
  // effacée à 08:28:30 par une nouvelle sauvegarde de la fiche).
  if (!next.signingStartedAt && originalDoc?.signingStartedAt) {
    next.signingStartedAt = originalDoc.signingStartedAt;
  }
  return next;
};

/**
 * Un devis ou un contrat à signer vient d'être déposé sur la fiche : le client
 * est prévenu, avec un lien direct vers sa page « Signature ».
 *
 * Déposé ou REMPLACÉ (nouvelle version) : dans les deux cas, il y a quelque
 * chose de nouveau à relire. Coché « Fait par e-mail » sans fichier : rien —
 * le document est déjà parti par e-mail.
 *
 * Seulement si l'accès à l'espace est OUVERT : inviter à signer dans un espace
 * où l'on ne peut pas entrer serait une impasse. L'accès fermé se voit sur
 * l'onglet « Signature », avec son bouton d'envoi.
 */
const SIGN_DOCS: { field: string; noun: string }[] = [
  { field: "quoteDocument", noun: "devis" },
  { field: "contractToSignDocument", noun: "contrat" },
];

const mediaId = (v: unknown) => (v && typeof v === "object" ? (v as { id?: unknown }).id : v) ?? null;

const notifyDocumentAvailable: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const arrived = SIGN_DOCS.filter(({ field }) => {
    const now = mediaId(doc?.[field]);
    return now != null && String(now) !== String(mediaId(publishedBefore(req, doc, previousDoc, field)) ?? "");
  });
  if (!arrived.length || doc?._status === "draft" || req.context?.skipDocumentNotice) return doc;

  const account = (
    await req.payload.find({
      collection: "client-portal-accounts",
      where: { client: { equals: doc.id } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    })
  ).docs[0] as { email?: string; firstName?: string | null; active?: boolean } | undefined;
  if (!account?.email || account.active === false) {
    req.payload.logger.info(
      `[signature] ${arrived.map((a) => a.noun).join(", ")} déposé pour ${doc.id} : espace client fermé, client non prévenu.`,
    );
    return doc;
  }

  const payload = req.payload;
  // Le contrat seul si les deux arrivent ensemble : c'est la dernière étape.
  const noun = arrived[arrived.length - 1].noun as SignableKind;
  // Hors de la requête (afterResponse) : sans `req`, une lecture neuve voit le parcours. Même envoi
  // que le bouton de l'onglet « Signature » (voir document-notice).
  afterResponse(async () => {
    const result = await sendDocumentNotice(payload, doc as never, noun);
    if (!result.ok) payload.logger.info(`[signature] avis « ${noun} disponible » pour ${doc.id} non envoyé : ${result.reason}`);
  }, (e) => payload.logger.error(`[signature] avis « ${noun} disponible » non envoyé : ${e}`));
  return doc;
};

/**
 * Au passage « En signature » : le parcours « Mise en production », et
 * l'espace client qui servira à signer.
 *
 * Quel que soit le chemin — « Je continue » en fin de test (synchro du
 * parcours), ou la fiche passée « En signature » à la main (Kanban, fiche) —
 * voir startProductionJourney, qui clôt au besoin la phase de test encore
 * ouverte.
 *
 * L'accès est créé fermé, ou ouvert avec l'invitation si le modal l'a demandé.
 * Une affaire issue d'un test a déjà le sien : rien n'est touché sans demande.
 *
 * Un échec ne bloque jamais la bascule : le parcours et l'accès se rattrapent
 * (repasser la fiche « En signature », bouton de l'onglet « Signature »).
 */
const openProduction: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const ctx = req.context as Record<string, unknown>;
  const invite = ctx[SEND_INVITE] === true;
  delete ctx[SEND_INVITE];

  const entered = doc?.clientStatus === "en-signature" && previousDoc?.clientStatus !== "en-signature";
  if (!entered || doc?._status === "draft") return doc;

  await startProductionJourney(req.payload, doc.id, req);

  const result = await ensureSigningAccess(req.payload, doc.id, { invite }, req);
  if (!result.ok) {
    req.payload.logger.warn(`[signature] accès espace client de ${doc.id} : ${result.reason}.`);
  }
  return doc;
};

/**
 * Une affaire passe en « Gagnée » : l'équipe l'apprend, avec le montant mensuel
 * (voir notifyClientWon ; qui le reçoit se règle dans « E-mails de l'équipe »).
 *
 * À la MODIFICATION d'une affaire qui n'avait pas encore de contrat (prospect,
 * en test, en signature — le chemin normal finit par « En signature » →
 * « Gagnée », parcours compris) et par une PERSONNE, ou par la synchro d'un
 * parcours qu'une personne a fait avancer. Pas à la création (une fiche saisie
 * directement « Gagnée » est un client existant qu'on enregistre), pas au
 * retour d'une « Résiliée » ou « Archivée ». Le montant est relu sur la fiche
 * enregistrée (`caPaye`, calculé avant l'écriture). Après la réponse : celui
 * qui a cliqué attend son écran.
 */
const notifyWon: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  if (!isNewSignature(operation, previousDoc?.clientStatus, doc?.clientStatus) || doc?._status === "draft") return doc;
  const partnerId = typeof doc.partner === "object" ? doc.partner?.id : doc.partner;
  afterResponse(async () => {
    const partner = partnerId
      ? ((await req.payload.findByID({ collection: "partners", id: partnerId, depth: 0, overrideAccess: true }).catch(() => null)) as { displayName?: string } | null)
      : null;
    await notifyClientWon(req.payload, {
      clientId: doc.id,
      clientName: doc.companyName ?? "Un client",
      partnerName: partner?.displayName ?? null,
      monthlyHT: Number(doc.caPaye ?? 0),
      licences: doc.licences ?? null,
      billingStart: doc.contractStartDate ?? null,
      billingPeriod: doc.billingPeriod ?? null,
      paymentMethod: doc.paymentMethod ?? null,
    });
  });
  return doc;
};

/**
 * « Formation incluse » cochée : le parcours « Formation » s'ouvre. Réservé à
 * TIM, qui seul bâtit le plan — la case n'est proposée qu'à un admin, et le
 * serveur ne l'honore que pour lui. Un échec ne bloque pas l'enregistrement :
 * la formation s'ouvre aussi depuis l'encart de la fiche. Hors transaction de
 * la fiche (voir openTraining), pour qu'un échec ne l'annule pas.
 */
const openTrainingOnRequest: CollectionAfterChangeHook = async ({ doc, req }) => {
  const ctx = req.context as Record<string, unknown>;
  const wanted = ctx[OPEN_TRAINING] === true;
  delete ctx[OPEN_TRAINING];
  if (!wanted || doc?._status === "draft" || !hasAdminRole(req.user)) return doc;
  await openTraining(req.payload, doc.id, { openedBy: req.user?.id ?? null });
  return doc;
};

/**
 * Champs quantité/prix cachés : la SAISIE se fait via le tableau custom
 * (LicencesTable), mais les valeurs sont stockées dans ces vrais champs (liés
 * au tableau par useField). `hidden` = présent dans l'état + en base, non rendu.
 */
/**
 * Onglets liés à la phase de test (dossier de démarrage, espace client) : ils
 * n'apparaissent qu'à partir du moment où un test existe.
 *
 * Sur un prospect ou un client « en cours », ces écrans n'ont rien à montrer et
 * rien à demander — ils encombrent la fiche de deux onglets vides. On les
 * affiche donc à partir de « En test » (le statut que pose le Kanban quand on
 * date la phase), et on les GARDE ensuite : les données du dossier survivent au
 * test, y compris sur un client devenu actif ou résilié.
 */
const hasTestPhase = (data?: { clientStatus?: string; portalOpened?: boolean }): boolean =>
  !isPipelineStatus(data?.clientStatus ?? DEFAULT_CLIENT_STATUS) || data?.portalOpened === true;

/**
 * Le bouton d'ouverture ne s'affiche que là où il a un sens : sur un prospect
 * dont l'espace n'est pas déjà ouvert. Ailleurs, les onglets sont là.
 */
const canOpenPortal = (data?: { clientStatus?: string; portalOpened?: boolean }): boolean =>
  isPipelineStatus(data?.clientStatus ?? DEFAULT_CLIENT_STATUS) && data?.portalOpened !== true;

/**
 * Onglet « Contrat client » : réservé aux affaires GAGNÉES (et à ce qu'elles
 * deviennent — résiliées, archivées).
 *
 * Tant qu'on négocie, il n'y a pas de contrat à décrire : mode de paiement,
 * date de signature et document signé n'ont aucun objet. Une affaire perdue n'en
 * a jamais eu non plus. L'onglet apparaît dès la bascule en « Gagnée » — au
 * moment exact où le modal réclame la date de début de contrat.
 *
 * « Facturation client » suit une autre règle : toujours visible, mais rangé en
 * DERNIER. Ses champs (SIREN, adresse) se collectent parfois dès la négociation.
 */
const hasContract = (data?: { clientStatus?: string }): boolean =>
  hasContractPhase(data?.clientStatus ?? DEFAULT_CLIENT_STATUS);

/**
 * Onglet « Signature » : dès que le process est lancé (« Je continue » en fin
 * de test, ou passage en « Gagnée »), et pour toute affaire déjà signée.
 */
const showSigning = (data?: Record<string, unknown>): boolean =>
  signingStarted(data ?? {}) || hasContract(data as { clientStatus?: string });

/** Une étape documentaire : le fichier à gauche, sa date à droite. */
/**
 * Une ligne de document du process de signature : le fichier à gauche (pleine
 * largeur, zone de dépôt compacte), sa date à droite (largeur fixe). Les
 * lignes sont regroupées par document (« Devis », « Contrat ») : les libellés
 * restent courts, le bloc dit de quoi il s'agit.
 */
const signingDocRow = (
  doc: { name: string; label: string },
  date: { name: string; label: string },
): Field => ({
  type: "row",
  admin: { className: "sig-doc-row" },
  fields: [
    {
      name: doc.name,
      type: "upload",
      relationTo: "media",
      label: doc.label,
      admin: {
        className: "direct-upload--compact",
        custom: { accept: "application/pdf,image/*", noun: "un PDF" },
        components: { Field: "/admin/fields/DirectUpload#default" },
      },
    },
    {
      name: date.name,
      type: "date",
      label: date.label,
      admin: { date: { pickerAppearance: "dayOnly", displayFormat: "dd/MM/yyyy" } },
    },
  ],
});

/** Un bloc « Devis » ou « Contrat » : l'original à signer, puis la version signée. */
const signingDocGroup = (label: string, rows: Field[]): Field => ({
  type: "collapsible",
  label,
  admin: {
    initCollapsed: false,
    className: "sig-docs",
    description: "Chaque date se pose au dépôt du document — ici, par le client dans son espace, ou par « Fait par e-mail ».",
  },
  fields: rows,
});

const hiddenNum = (name: string, def: number): Field => ({
  name,
  type: "number",
  defaultValue: def,
  min: 0,
  admin: { hidden: true },
});

export const PartnerClients: CollectionConfig = {
  slug: "partner-clients",
  // Libellé « Opportunités » : la liste couvre tout le pipeline commercial, du
  // prospect au client résilié. Le slug `partner-clients` reste inchangé — le
  // renommer casserait relations, URLs et migrations pour un simple intitulé.
  labels: { singular: "Opportunité", plural: "Opportunités" },
  // Tri par défaut de la liste : « actifs en premier » (via le rang `statusRank`),
  // plutôt que par date de création. L'onglet « Tous » réapplique ce tri (cf. tabs).
  defaultSort: "statusRank",
  admin: {
    useAsTitle: "companyName",
    defaultColumns: [
      "companyName",
      "partner",
      "signatureDate",
      "clientStatus",
      "caPaye",
      "commissionMonthly",
    ],
    group: "Partenaires",
    // Boutons natifs masqués → toutes les actions passent par le menu 3-points.
    components: {
      edit: {
        // Boutons natifs masqués → un seul bouton « intelligent » à la place.
        SaveButton: "/modules/partner/admin/HiddenControl#HiddenControl",
        SaveDraftButton: "/modules/partner/admin/HiddenControl#HiddenControl",
        PublishButton: "/modules/partner/admin/HiddenControl#HiddenControl",
        // « Annuler la publication » retiré : le retour en brouillon n'a de sens
        // que pour une fiche incomplète non enregistrée (géré par SmartSaveButton),
        // pas pour rétrograder une fiche déjà validée.
        UnpublishButton: "/modules/partner/admin/HiddenControl#HiddenControl",
        // Bouton « Publier » / « Enregistrer le brouillon » (création + édition).
        beforeDocumentControls: [
          // Le retour « ← Clients apportés » est injecté en tête pour toutes les
          // collections (voir withBackToList dans payload.config.ts).
          "/modules/partner/admin/SmartSaveButton#SmartSaveButton",
          // Modal de confirmation d'archivage (monté en permanence, ouvert par le menu).
          "/modules/partner/admin/ArchiveClientModal#ArchiveClientModal",
          // Fusion d'un doublon dans une fiche existante (monté en permanence, ouvert par le menu).
          "/modules/partner/admin/MergeClientModal#MergeClientModal",
        ],
        // « Archiver » ajouté au menu 3-points natif (édition).
        editMenuItems: ["/modules/partner/admin/PartnerClientEditMenu#PartnerClientEditMenu"],
      },
      // En-tête de liste : bascule Tableau/Kanban. En mode tableau, affiche les
      // onglets de statut (pré-filtrage) ; en mode kanban, le board par statut.
      beforeListTable: ["/modules/partner/admin/PartnerClientsViewSwitcher#PartnerClientsViewSwitcher"],
      // Ligne de total (CA + commissions) sous le tableau.
      afterListTable: ["/modules/partner/admin/PartnerClientsTotals#PartnerClientsTotals"],
    },
  },
  // Retire « Dupliquer » du menu 3-points natif.
  disableDuplicate: true,
  // Verrouillage de document désactivé : Payload verrouille une fiche pendant
  // son édition et refuse alors de la SUPPRIMER (« Document is currently locked
  // and cannot be deleted »). Comme les fiches client sont éditées par peu de
  // personnes, on désactive ce verrou pour pouvoir supprimer depuis la fiche.
  lockDocuments: false,
  // Clients : partenaire-métier = CRU scopé à sa fiche ; admin = tout.
  // SUPPRESSION réservée à l'admin (un partenaire ne peut pas supprimer un client) →
  // retire aussi le bouton « Supprimer » des contrôles de document pour le métier.
  access: { ...metierOwnedAccess, delete: isAdmin },
  // Brouillons : permet de créer un client incomplet (sans l'e-mail requis).
  // Les champs obligatoires ne sont exigés qu'à la publication.
  versions: { drafts: true },
  // enforcePartnerField : un partenaire est forcé sur SA fiche (anti-usurpation).
  hooks: {
    // requireTestSchedule en TÊTE : le passage « En test » est refusé avant tout
    // calcul, plutôt que d'échouer à mi-chemin sur une fiche déjà recalculée.
    beforeChange: [
      setPhoneDigits,
      setNaf,
      geocodeClient,
      requireTestSchedule,
      requireEmailFromTest,
      requireContractStart,
      requireLossReason,
      clearIntakeIssues,
      enforcePartnerField(),
      setStatusRank,
      computeCA,
      stampDocuments,
      stampSigning,
      // En dernier : relit la version publiée, pour les hooks « pièce arrivée ».
      rememberPublishedDocs,
    ],
    // Les faits saisis ici cochent les étapes du parcours correspondantes.
    // `enrollSequence` en dernier : il ouvre ou ferme une séquence de relance
    // sur les transitions de « Perdue », et ne doit jamais faire échouer un
    // enregistrement — on ne refuse pas de clore une affaire parce qu'un envoi
    // futur n'a pas pu être planifié.
    afterChange: [
      armJourneySteps,
      writeJournal,
      openProduction,
      openTrainingOnRequest,
      notifyDocumentAvailable,
      linkSignedContract,
      enrollSequence,
      sendGa4Steps,
      // Le % de signature suit le statut : les développements demandés aussi.
      refreshPotentialOnStatus,
      // « Gagnée » : l'équipe l'apprend, avec le montant mensuel.
      notifyWon,
    ],
    // Vide ce qui n'existe que par ce client avant de le supprimer, sans quoi
    // Postgres refuse la suppression (cf. deleteClientChildren).
    beforeDelete: [deleteClientChildren],
  },
  fields: [
    // Recherche INSEE (préremplissage) — tout en haut du formulaire : remplit
    // « Entreprise cliente », raison sociale, SIREN, TVA et adresse d'un coup.
    // Masquée dès qu'« Entreprise cliente » est renseignée ; réapparaît si on
    // efface ce champ (permet de relancer une recherche).
    /**
     * TÊTE DE FICHE : deux champs, et c'est tout.
     *
     * Ce qui QUALIFIE l'opportunité (statut, apporteur, provenance, identifiant
     * Brevo, date de fin) est passé dans la COLONNE LATÉRALE. Empilés en pleine
     * largeur, ces champs poussaient les onglets sous la ligne de flottaison :
     * il fallait faire défiler pour atteindre l'historique, c'est-à-dire l'écran
     * qu'on vient consulter.
     *
     * Dans la barre latérale, ils restent visibles DEPUIS N'IMPORTE QUEL ONGLET —
     * le statut sous les yeux pendant qu'on saisit des licences, ce que la
     * disposition précédente ne permettait pas.
     */
    {
      name: "inseeLookup",
      type: "ui",
      admin: {
        condition: (data) => !data?.companyName,
        components: { Field: "/modules/partner/admin/InseeLookup#InseeLookup" },
      },
    },
    /**
     * Ce qui n'a pas pu entrer tel quel depuis le formulaire (e-mail mal
     * formé, téléphone illisible). La fiche existe, « Nouvelle » — on ne perd
     * pas un lead pour un accent — et l'alerte reste en tête jusqu'à ce que le
     * champ soit corrigé (voir clearIntakeIssues).
     */
    /**
     * Le point sur la carte de l'accueil : posé par geocodeClient (Base
     * Adresse Nationale) quand l'adresse de facturation change. Jamais saisi.
     */
    /**
     * Process de signature — hors onglets : un champ dans un onglet masqué par
     * sa condition n'est pas toujours transmis, et ces deux-là doivent l'être
     * au moment exact où la fiche passe « Gagnée ».
     */
    { name: "signingStartedAt", type: "date", admin: { hidden: true } },
    { name: "sendPortalInvite", type: "checkbox", virtual: true, admin: { hidden: true } },
    { name: "openTraining", type: "checkbox", virtual: true, admin: { hidden: true } },
    {
      name: "geo",
      type: "group",
      admin: { hidden: true },
      fields: [
        { name: "lat", type: "number" },
        { name: "lng", type: "number" },
        { name: "city", type: "text" },
        { name: "postcode", type: "text" },
        { name: "label", type: "text" },
        { name: "source", type: "text" },
      ],
    },
    {
      name: "intakeAlert",
      type: "ui",
      admin: { components: { Field: "/modules/partner/admin/IntakeAlert#IntakeAlert" } },
    },
    {
      name: "intakeIssues",
      type: "array",
      admin: { hidden: true },
      fields: [
        { name: "field", type: "text" },
        { name: "raw", type: "text" },
        { name: "message", type: "text" },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "companyName",
          type: "text",
          label: "Entreprise cliente",
          required: true,
          admin: { width: "50%" },
        },
        {
          // En tête de fiche et non dans « Facturation client » : cet onglet est
          // rangé en dernier. Le champ n'est plus requis à la création : un
          // lead dont l'adresse est mal tapée doit ENTRER dans le Kanban, avec
          // une alerte, plutôt que d'être perdu (voir requireEmailFromTest —
          // l'adresse devient obligatoire à la phase de test).
          name: "email",
          type: "email",
          label: "Adresse e-mail",
          admin: { width: "50%", description: "Contact, puis envoi des factures. Obligatoire dès la phase de test." },
        },
      ],
    },

    // ─── Colonne latérale ────────────────────────────────────────────────────
    /**
     * Espace client ouvert HORS phase de test.
     *
     * Un prospect à qui l'on fait essayer le produit a besoin d'accès et d'un
     * dossier (ses chantiers, ses salariés) ; il n'a pas besoin d'une séquence
     * de mails sur quatre semaines. Ce drapeau ouvre les écrans sans rien
     * déclencher — voir OpenPortalButton.
     *
     * Posé par le bouton, jamais à la main : c'est un fait (« on a ouvert un
     * espace »), pas un réglage à cocher au hasard d'une relecture de fiche.
     */
    {
      name: "portalOpened",
      type: "checkbox",
      label: "Espace client ouvert",
      defaultValue: false,
      admin: { hidden: true },
    },
    {
      // Nommé `clientStatus` (et non `status`) pour éviter la collision de
      // nom d'enum avec le champ `_status` des brouillons dans la table de
      // versions (les deux se réduiraient à « ..._version_status »).
      name: "clientStatus",
      type: "select",
      label: "Statut",
      // Une opportunité naît « Nouvelle » : la mettre « Gagnée » d'office ferait
      // entrer un client dans le CA et les commissions dès sa création.
      defaultValue: DEFAULT_CLIENT_STATUS,
      admin: {
        position: "sidebar",
        components: {
          // En tableau : pastille colorée (même code couleur que le Kanban).
          Cell: "/modules/partner/admin/ClientStatusCell#ClientStatusCell",
          // Dans le formulaire : champ custom qui intercepte le passage à
          // « En test » (modal de démarrage) et à « Gagnée » (date de début de
          // contrat) — les mêmes que ceux du Kanban.
          Field: "/modules/marketing/admin/ClientStatusField#ClientStatusField",
        },
      },
      options: CLIENT_STATUS_OPTIONS,
    },
    {
      // Le % de signature, sous le statut qui le porte (voir lib/signature-score.ts) :
      // calculé à l'affichage, jamais stocké sur la fiche — il suit le statut saisi.
      name: "signatureScore",
      type: "ui",
      admin: {
        position: "sidebar",
        components: { Field: "/modules/partner/admin/SignatureScoreBox#SignatureScoreBox" },
      },
    },
    {
      name: "partner",
      type: "relationship",
      relationTo: "partners",
      label: "Partenaire apporteur",
      required: true,
      index: true,
      // Anti-usurpation : `enforcePartnerField` (beforeChange) force déjà la valeur
      // sur SA fiche pour un rôle partenaire. Côté UI on VERROUILLE pour le métier :
      //  - access create/update réservé à l'admin → champ en lecture seule (le
      //    métier ne peut pas changer la sélection ; enforcé aussi côté serveur) ;
      //  - allowEdit/allowCreate = false → masque l'icône crayon (édition inline de
      //    la fiche liée) et le bouton « créer », inutiles ici. L'admin garde le
      //    choix via le menu déroulant.
      access: { create: adminOnlyField, update: adminOnlyField },
      admin: {
        position: "sidebar",
        allowEdit: false,
        allowCreate: false,
      },
      // Pré-rempli : la valeur passée en query (?partner=<id>) lors d'un
      // « + Ajouter un client » depuis une fiche partenaire ; sinon la fiche
      // liée au compte — verrouillée pour un rôle partenaire, simple défaut
      // pour un admin qui est AUSSI apporteur (il peut la changer).
      defaultValue: ({ req }) => {
        const p = req?.searchParams?.get?.("partner");
        if (p && hasAdminRole(req?.user)) return p;
        const own = partnerIdOf(req?.user);
        return own != null ? own : undefined;
      },
    },
    {
      // ── Pourquoi ça s'arrête ─────────────────────────────────────────────
      // Renseigné au moment du geste (modal), modifiable ensuite. Sans motif,
      // une affaire perdue ne dit rien : on constate un chiffre qui baisse sans
      // savoir quoi corriger.
      name: "lossReason",
      type: "select",
      label: "Motif",
      options: LOSS_REASON_OPTIONS,
      index: true,
      admin: {
        position: "sidebar",
        condition: (data) => needsLossReason(data?.clientStatus),
        description: "Pourquoi l'affaire s'est arrêtée.",
      },
    },
    {
      name: "lossReasonDetail",
      type: "textarea",
      label: "Précision",
      admin: {
        position: "sidebar",
        condition: (data) => needsLossReason(data?.clientStatus),
        description: "Facultatif — ce que le motif ne dit pas.",
      },
    },
    {
      /**
       * Où en est la relance automatique. Sous le motif de perte, parce que
       * c'est le motif qui l'a ouverte — et parce qu'on lit les deux ensemble
       * avant de rappeler quelqu'un.
       *
       * Ne s'affiche que s'il y a quelque chose à dire : le composant ne rend
       * rien quand la fiche n'a jamais été enrôlée.
       */
      name: "sequenceState",
      type: "ui",
      admin: {
        position: "sidebar",
        components: { Field: "/modules/marketing/admin/SequenceState#SequenceState" },
      },
    },
    {
      name: "resiliationDate",
      type: "date",
      label: "Date de fin de contrat",
      admin: {
        position: "sidebar",
        date: { pickerAppearance: "dayOnly", displayFormat: "dd/MM/yyyy" },
        // Visible dès que le contrat est terminé : client résilié OU archivé.
        condition: (data) => needsEndDate(data?.clientStatus),
        description: "La commission du partenaire s'arrête à cette date.",
      },
    },
    {
      // Un lead du site vitrine n'a pas la même fraîcheur qu'une fiche saisie à
      // la main : on le dit, plutôt que de laisser deviner.
      name: "source",
      type: "select",
      label: "Provenance",
      defaultValue: "manuelle",
      /**
       * Canal d'ACQUISITION, et non moyen technique d'arrivée : c'est ce qu'on
       * veut lire sur une fiche et croiser dans les statistiques.
       *
       * `site-vitrine` est conservée pour les fiches importées de Brevo — les
       * renommer ferait mentir l'historique, qui ne savait pas distinguer SEO
       * et SEA. Les nouveaux leads prennent une valeur précise.
       *
       * Liste tenue dans le registre unique des canaux (core/lib/channels.ts).
       */
      options: PROVENANCE_OPTIONS,
      admin: { position: "sidebar", readOnly: true },
    },
    {
      // Ce que le prospect DÉCLARE (16/11/2026, un clic après son rendez-vous ou dans l'accusé de réception) — à côté
      // de la provenance calculée : le bouche-à-oreille et l'IA qui a cité TIM ne laissent pas de trace.
      name: "heardFrom",
      type: "select",
      label: "Comment il nous a connus (déclaré)",
      options: HEARD_FROM.map(({ label, value }) => ({ label, value })),
      admin: { position: "sidebar" },
    },
    {
      /**
       * Effectif déclaré au formulaire. En TEXTE et non en liste : les tranches
       * sont modifiables en back-office côté formulaire, et une valeur d'enum
       * qui n'existerait pas encore ferait échouer la création du lead — donc
       * perdre le lead pour un libellé.
       */
      name: "collaborateurs",
      type: "text",
      label: "Effectif",
      index: true,
      admin: {
        position: "sidebar",
        readOnly: true,
        condition: (data) => Boolean(data?.collaborateurs),
        description: "Déclaré au formulaire du site vitrine.",
      },
    },
    {
      // Soumission dont vient cette fiche. Clé anti-doublon, comme `brevoDealId`
      // l'était pour l'import : une soumission ne peut créer qu'une opportunité.
      name: "formSubmission",
      type: "relationship",
      relationTo: "form-submissions",
      label: "Soumission",
      index: true,
      unique: true,
      admin: {
        position: "sidebar",
        readOnly: true,
        condition: (data) => Boolean(data?.formSubmission),
      },
    },
    {
      // Ce que GA4 a reçu de cette opportunité (plan de mesure, phase 2.2) : une
      // ligne par étape franchie, tenue à part (voir modules/analytics/collections/Ga4Sends.ts).
      name: "ga4Sends",
      type: "join",
      collection: "ga4-sends",
      on: "client",
      label: "Envois GA4",
      admin: {
        position: "sidebar",
        allowCreate: false,
        defaultColumns: ["step", "reachedAt", "sentAt", "value", "error"],
        description: "Démo programmée et signature renvoyées à GA4, si la demande d'origine porte un identifiant GA4.",
      },
    },
    {
      // Identifiant de l'opportunité Brevo dont vient ce lead. C'est la CLÉ
      // ANTI-DOUBLON de l'import : sans elle, chaque passage du cron recréerait
      // les mêmes fiches. Indexé (une lecture par lead traité), unique (deux
      // fiches ne peuvent pas revendiquer la même opportunité Brevo).
      name: "brevoDealId",
      type: "text",
      label: "Opportunité Brevo",
      index: true,
      unique: true,
      admin: { position: "sidebar", readOnly: true, condition: (data) => Boolean(data?.brevoDealId) },
    },

    // ─── Onglets : historique, facturation, licences, contrat, démarrage ─────
    {
      type: "tabs",
      tabs: [
        // ── Historique : ce qu'on a fait, et ce qui reste à faire ───────────
        // EN PREMIER, c'est-à-dire l'onglet ouvert par défaut. Sur un lead, les
        // onglets d'après-signature sont masqués et les autres ne font que
        // décrire un état ; l'historique, lui, dit où on en est et ce qui reste
        // à faire — la première chose qu'on veut voir en ouvrant une fiche.
        {
          // Sans description : l'onglet montre déjà ce qu'il contient, et cette
          // ligne poussait la chronologie vers le bas à chaque ouverture.
          label: "Historique",
          fields: [
            {
              // Ce que le lead a demandé sur le site (besoins cochés, date de
              // réception). Sa place est ICI : c'est le premier événement de la
              // vie de l'opportunité, pas une propriété de son en-tête — et il
              // n'existe que pour les fiches venues du site vitrine.
              //
              // En lecture seule : c'est une trace de ce qui est arrivé, pas une
              // note de travail. La retoucher effacerait la demande d'origine.
              name: "leadNotes",
              type: "textarea",
              label: "Demande du lead",
              admin: {
                readOnly: true,
                condition: (data) => Boolean(data?.leadNotes),
                description: "Repris du formulaire du site vitrine.",
              },
            },
            {
              name: "historyBoard",
              type: "ui",
              admin: {
                components: { Field: "/modules/partner/admin/ClientHistory#ClientHistory" },
              },
            },
          ],
        },
        // ── Besoins : ce que ce client attend du produit ────────────────────
        // Juste après l'historique, parce que c'est la même question posée
        // autrement : « où en est-on avec eux ? ». Réservé à l'admin — le suivi
        // des développements est un outil de pilotage interne.
        {
          label: "Besoins",
          admin: { condition: adminOnlyTab },
          fields: [
            /**
             * Ouvrir un développement SANS quitter la fiche : le besoin d'un
             * prospect se perd entre le formulaire du site et le tableau des
             * développements. Le tiroir montre ce qu'il a demandé et rattache le
             * client d'office.
             */
            {
              name: "createDevelopment",
              type: "ui",
              admin: {
                components: {
                  Field: "/modules/dev/admin/CreateDevelopment#NeedFromOpportunity",
                },
              },
            },
            {
              /**
               * Les développements que ce client attend. Le lien est stocké sur
               * le DÉVELOPPEMENT (`opportunities`), jamais ici : un même besoin
               * est presque toujours porté par plusieurs clients, et c'est
               * précisément ce que le module sert à voir.
               */
              name: "developments",
              type: "join",
              collection: "developments",
              on: "opportunities",
              label: false,
              access: { read: adminOnlyFieldRead },
              admin: {
                allowCreate: false,
                defaultColumns: ["number", "title", "type", "status", "priority", "dueDate"],
                description:
                  "Ce que ce client attend. Pour l'ajouter à un développement existant, ouvrez-le et renseignez « Demandé par ».",
              },
            },
          ],
        },
        {
          label: "Licences et prestations",
          fields: [
            {
              name: "licences",
              type: "group",
              label: false,
              fields: [
                // Tableau de saisie (lié aux champs cachés ci-dessous par useField).
                {
                  name: "table",
                  type: "ui",
                  admin: {
                    components: { Field: "/modules/partner/admin/LicencesTable#LicencesTable" },
                  },
                },
                hiddenNum("adminQty", 0),
                hiddenNum("adminPrice", LICENCE_BASE_PRICES.admin),
                hiddenNum("conducteurQty", 0),
                hiddenNum("conducteurPrice", LICENCE_BASE_PRICES.conducteur),
                hiddenNum("chefChantierQty", 0),
                hiddenNum("chefChantierPrice", LICENCE_BASE_PRICES.chefChantier),
                hiddenNum("chefEquipeQty", 0),
                hiddenNum("chefEquipePrice", LICENCE_BASE_PRICES.chefEquipe),
                hiddenNum("compagnonQty", 0),
                hiddenNum("compagnonPrice", LICENCE_BASE_PRICES.compagnon),
                hiddenNum("bureauQty", 0),
                hiddenNum("bureauPrice", LICENCE_BASE_PRICES.bureau),
                hiddenNum("magasinierQty", 0),
                hiddenNum("magasinierPrice", LICENCE_BASE_PRICES.magasinier),
                hiddenNum("visuelQty", 0),
                hiddenNum("visuelPrice", LICENCE_BASE_PRICES.visuel),
                // Les agences du client, 40 € HT chacune par mois (16/12/2026) — voir pricing.AGENCE.
                hiddenNum("agenceQty", 0),
                hiddenNum("agencePrice", LICENCE_BASE_PRICES.agence),
                // Les modules pris (Planning, Pointage, Stock) : cochés dans le tableau pendant le rendez-vous
                // (16/11/2026). Aucun module coché : la fiche se calcule comme avant. (Le paiement annuel, lui, est la
                // périodicité de facturation « annuelle ».)
                ...MODULES.map((m): Field => ({ name: m.field, type: "checkbox", defaultValue: false, admin: { hidden: true } })),
                // Remise facultative par ligne, en % OU en € par licence (deux
                // nombres plutôt qu'un type + une valeur : pas d'enum en base).
                ...BILLING_LINES.flatMap((p) => [hiddenNum(`${p.key}DiscountPct`, 0), hiddenNum(`${p.key}DiscountAmount`, 0)]),
              ],
            },
            /**
             * Mouvements de licences — client facturé sur plusieurs mois
             * (trimestre…), payé d'avance. Notés seuls à chaque enregistrement
             * qui change une quantité (fiche gagnée) ; la date se corrige si le
             * changement a pris effet un autre jour. La régularisation à
             * ajouter à la prochaine facture s'en calcule (encart Facturation
             * Pennylane, Analyses → Facturation, rappels du rapprochement).
             */
            {
              // JSON : un tableau compact maison (une ligne par licence) plutôt que l'éditeur de
              // tableaux de Payload, trop encombrant pour quelques chiffres (Charlie, 05/11/2026).
              // Forme : [{ at, lines: [{ profile, before, after, price }] }] — voir lib/regularisation.ts.
              name: "licenceMoves",
              type: "json",
              label: "Mouvements de licences",
              admin: {
                // Une fois le client signé seulement (avant, les licences sont un devis), et au-dessus du mémo des prestations.
                condition: (data, sibling, ctx) => adminOnlyTab(data, sibling, ctx) && hasContractPhase(data?.clientStatus) && billingPeriodMonths(data?.billingPeriod) > 1,
                components: { Field: "/modules/partner/admin/LicenceMovesField#LicenceMovesField" },
              },
            },
            {
              // Le MÉMO des prestations ponctuelles évoquées avec le prospect (formation, développement, mise en
              // place) : un rappel interne, sous le tableau des licences, pour composer l'offre pendant l'appel.
              // Il ne compte ni dans le CA mensuel, ni dans l'e-mail d'offre, ni dans le contrat (Charlie, 16/10/2026).
              name: "prestations",
              type: "group",
              label: false,
              fields: [
                {
                  name: "table",
                  type: "ui",
                  admin: { components: { Field: "/modules/partner/admin/PrestationsMemo#PrestationsMemo" } },
                },
                ...PRESTATIONS.flatMap((x) => [hiddenNum(`${x.key}Qty`, 0), hiddenNum(`${x.key}Price`, x.price)]),
                { name: "note", type: "textarea", label: "Mémo de l'appel", admin: { rows: 3, placeholder: "Ce qui a été dit : besoin, délai, objections, prochaine étape…" } },
              ],
            },
            // Ce que Pennylane facture, face à ce qui est saisi juste au-dessus.
            // Réservé à TIM : ce qu'on facture ne regarde pas le partenaire.
            {
              name: "pennylaneBox",
              type: "ui",
              admin: {
                condition: adminOnlyTab,
                components: { Field: "/modules/partner/admin/PennylaneCompare#PennylaneCompare" },
              },
            },
            // Historique mensuel, sous le tableau des licences.
            {
              name: "historyBox",
              type: "ui",
              admin: {
                components: { Field: "/modules/partner/admin/PartnerClientHistory#PartnerClientHistory" },
              },
            },
          ],
        },
        // ── Signature : du « oui » au contrat signé (voir lib/signing) ──────
        {
          label: "Signature",
          admin: { condition: showSigning },
          description:
            "Du « oui » au contrat signé. Chaque étape se coche quand son document est déposé — ici, ou par le client dans son espace. Passé par e-mail ? Cochez « Fait par e-mail ».",
          fields: [
            {
              // Deux sous-onglets : les étapes et leurs documents, puis les e-mails —
              // la liste des envois ne noie plus les étapes qu'on vient travailler.
              type: "tabs",
              tabs: [
                {
                  label: "Étapes",
                  fields: [
                    {
                      name: "signingChecklist",
                      type: "ui",
                      admin: {
                        components: { Field: "/modules/partner/admin/SigningChecklist#SigningChecklist" },
                      },
                    },
                    {
                      // Le contrat généré depuis le modèle : aperçu, personnalisation,
                      // envoi au client, historique des versions.
                      name: "contractBox",
                      type: "ui",
                      admin: { components: { Field: "/modules/partner/admin/ContractBox#ContractBox" } },
                    },
                    /**
                     * Anciens « Paramètres du contrat » : les conditions commerciales se
                     * saisissent désormais dans la préparation du contrat (étape
                     * « Informations »), sur le contrat lui-même. Ces colonnes restent
                     * en base, masquées : elles préremplissent le premier contrat des
                     * fiches déjà renseignées.
                     */
                    { name: "engagementMonths", type: "select", options: ENGAGEMENT_OPTIONS, admin: { hidden: true } },
                    { name: "preferentialYears", type: "number", admin: { hidden: true } },
                    { name: "contractTerritory", type: "text", admin: { hidden: true } },
                    { name: "integrationFee", type: "number", admin: { hidden: true } },
                    { name: "integrationOffered", type: "checkbox", admin: { hidden: true } },
                    signingDocGroup("Devis", [
                      signingDocRow({ name: "quoteDocument", label: "À signer" }, { name: "quoteSentAt", label: "Envoyé le" }),
                      signingDocRow({ name: "quoteSignedDocument", label: "Signé" }, { name: "quoteSignedAt", label: "Signé le" }),
                    ]),
                    signingDocGroup("Contrat", [
                      signingDocRow({ name: "contractToSignDocument", label: "À signer" }, { name: "contractSentAt", label: "Envoyé le" }),
                      signingDocRow({ name: "contractDocument", label: "Signé" }, { name: "signatureDate", label: "Signé le" }),
                    ]),
                    {
                      // Le dossier de preuve des signatures faites en ligne (code par
                      // e-mail) : qui, quand, d'où, empreinte du document. En lecture.
                      name: "electronicSignatures",
                      type: "join",
                      collection: "electronic-signatures",
                      on: "client",
                      label: "Signatures en ligne",
                      admin: {
                        allowCreate: false,
                        defaultColumns: ["kind", "status", "signerLastName", "signedAt", "signedDocument"],
                      },
                    },
                  ],
                },
                {
                  label: "E-mails",
                  description: "Les e-mails de signature : ce qui partira, après quel geste, ce que le client a fait de ce qui est parti, et s'il faut le relancer.",
                  fields: [
                    {
                      // Le même historique que l'onglet « E-mails » du parcours de mise en production.
                      name: "signingEmails",
                      type: "ui",
                      admin: {
                        components: { Field: "/modules/marketing/admin/JourneyEmails#ClientSigningEmails" },
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
        // ── Contrat client (métier + admin) — en dernier ────────────────────
        {
          label: "Contrat client",
          admin: { condition: hasContract },
          description:
            "Mode de paiement, conditions et contrat signé avec le client apporté.",
          fields: [
            {
              type: "row",
              fields: [
                {
                  name: "paymentMethod",
                  type: "select",
                  label: "Mode de paiement",
                  admin: { width: "50%" },
                  options: [
                    { label: "Prélèvement SEPA (Pennylane)", value: "prelevement-gocardless" },
                    { label: "Virement", value: "virement" },
                  ],
                },
                {
                  name: "paymentTerms",
                  type: "select",
                  label: "Conditions de paiement",
                  // Uniquement pour le virement (le prélèvement GoCardless est
                  // déclenché automatiquement, sans délai à choisir).
                  admin: {
                    width: "50%",
                    condition: (data) => data?.paymentMethod === "virement",
                    description: "Délai de règlement du virement.",
                  },
                  options: [
                    { label: "1er du mois", value: "1er-du-mois" },
                    { label: "7 jours", value: "7j" },
                    { label: "15 jours", value: "15j" },
                    { label: "30 jours", value: "30j" },
                    { label: "45 jours", value: "45j" },
                    { label: "60 jours", value: "60j" },
                  ],
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "billingPeriod",
                  type: "select",
                  label: "Périodicité de facturation",
                  defaultValue: "mensuelle",
                  admin: {
                    width: "50%",
                    description:
                      "Les licences de la fiche sont toujours PAR MOIS ; une facture trimestrielle en couvre trois. Doit correspondre à la fréquence de l'abonnement Pennylane.",
                  },
                  options: BILLING_PERIOD_OPTIONS,
                },
              ],
            },
            {
              // Dans un `row` : sinon `admin.width` est ignoré, le champ prend
              // toute la largeur et l'icône du calendrier file tout à droite.
              // (Date de signature et contrat signé : onglet « Signature ».)
              type: "row",
              fields: [
                {
                  // Signature et début de contrat sont deux dates différentes :
                  // on signe en mars pour un abonnement qui court au 1er avril.
                  // C'est CELLE-CI qui déclenche la facturation des licences
                  // (voir isBillableClient) — d'où sa présence dès la bascule en
                  // « Gagnée », demandée par le Kanban et le champ « Statut ».
                  name: "contractStartDate",
                  type: "date",
                  label: "Date de début de contrat",
                  index: true,
                  admin: {
                    width: "50%",
                    date: { pickerAppearance: "dayOnly", displayFormat: "dd/MM/yyyy" },
                    description:
                      "Début de l'abonnement mensuel : le CA et la commission ne comptent qu'à partir de cette date.",
                  },
                },
              ],
            },
          ],
        },
        // ── Dossier & accès : le poste de travail de TIM ────────────────────
        // Fusion de deux onglets qui montraient LES MÊMES données. « Dossier de
        // démarrage » listait salariés, chantiers, véhicules et engins en champs
        // `join` (une ligne à la fois, dans un tiroir) ; la console les affiche
        // à plat, éditables en tableau, en plein écran, avec les mots de passe
        // en face des utilisateurs — c'est-à-dire faits pour recopier dans TIM.
        // Deux écrans pour une même vérité, c'était un de trop.
        //
        // Ce qui n'existait QUE dans l'ancien onglet a été remonté ici : le logo,
        // l'état du dossier (il coche l'étape du parcours et déclenche la
        // relance) et sa date de transmission.
        {
          label: "Dossier & accès",
          admin: { condition: hasTestPhase },
          fields: [
            {
              // Déposé par le CLIENT depuis son espace, récupéré par TIM pour
              // habiller son compte de test. C'est la seule pièce du dossier
              // qu'on ne peut pas ressaisir à sa place : ni le SIREN ni l'INSEE
              // ne donnent le fichier.
              name: "logo",
              type: "upload",
              relationTo: "media",
              label: "Logo de l'entreprise",
              admin: {
                description:
                  "Déposé par le client depuis son espace. Téléchargez-le pour l'ajouter à son compte de test.",
                custom: { accept: "image/*", noun: "un logo" },
                components: { Field: "/admin/fields/DirectUpload#default" },
              },
            },
            {
              name: "onboardingRecap",
              type: "ui",
              admin: {
                components: { Field: "/modules/marketing/admin/OnboardingRecap#OnboardingRecap" },
              },
            },
            {
              type: "row",
              fields: [
                {
                  name: "onboardingStatus",
                  type: "select",
                  label: "État du dossier",
                  defaultValue: "en-cours",
                  options: ONBOARDING_STATUS_OPTIONS,
                  admin: {
                    width: "50%",
                    description: "« Transmis » = le client a fini sa saisie ; « Validé » = TIM a contrôlé.",
                  },
                },
                {
                  name: "onboardingSubmittedAt",
                  type: "date",
                  label: "Transmis le",
                  admin: {
                    width: "50%",
                    date: { pickerAppearance: "dayOnly", displayFormat: "dd/MM/yyyy" },
                    condition: (data) => data?.onboardingStatus !== "en-cours",
                  },
                },
              ],
            },
            {
              name: "preparationConsole",
              type: "ui",
              admin: {
                components: {
                  Field: "/modules/marketing/admin/PreparationConsole#PreparationConsole",
                },
              },
            },
          ],
        },
        {
          label: "Espace client",
          description:
            "Le compte qui permet au client de se connecter à l'espace support : code à usage unique, session de 24 h. Rien d'autre — les accès au logiciel TIM vivent dans l'onglet « Préparation des accès », sur la ligne de chaque utilisateur.",
          admin: { condition: hasTestPhase },
          fields: [
            {
              // Le tableau ci-dessous montre une LIGNE d'accès ; il ne dit pas
              // si le client a reçu son lien. C'est pourtant la seule question
              // qu'on se pose ici — d'où cet encart, et le bouton de renvoi.
              name: "portalAccessBox",
              type: "ui",
              admin: {
                components: {
                  Field: "/modules/marketing/admin/PortalAccessBox#PortalAccessBox",
                },
              },
            },
            {
              name: "portalAccounts",
              type: "join",
              collection: "client-portal-accounts",
              on: "client",
              label: "Compte de connexion",
              admin: {
                allowCreate: true,
                description:
                  "Un seul compte par client : l'e-mail du référent. Aucun mot de passe — un code à 6 chiffres lui est envoyé à chaque connexion.",
                defaultColumns: ["email", "firstName", "lastName", "active", "lastLoginAt"],
              },
            },
          ],
        },
        // ── Contact (tout à la fin) : contacts de l'entreprise cliente ───────
        {
          label: "Contact",
          fields: [
            {
              // Champ `join` : tableau des contacts liés (client-contacts.client),
              // lignes cliquables → drawer d'édition. `allowCreate` affiche le
              // bouton « Créer un Contact » → drawer d'ajout (client pré-rempli).
              // Voir ClientContacts.ts.
              name: "contacts",
              type: "join",
              collection: "client-contacts",
              on: "client",
              label: false,
              admin: {
                allowCreate: true,
                defaultColumns: ["firstName", "lastName", "role", "email", "phone", "timInactive"],
              },
            },
          ],
        },
        // Toujours visible, mais EN DERNIER : sur un lead, ces champs comptables
        // n'ont pas encore d'objet — ils ne doivent donc pas occuper le début de
        // la fiche. Ils restent accessibles pour qui a déjà l'information (un
        // SIREN, une adresse de facturation collectés pendant la négociation).
        {
          label: "Facturation client",
          description:
            "Éléments comptables du client, pour que TIM puisse le facturer. L'e-mail est requis (envoi des factures électroniques).",
          fields: [
            {
              type: "row",
              fields: [
                {
                  name: "raisonSociale",
                  type: "text",
                  label: "Raison sociale",
                  admin: { width: "50%", description: "Nom officiel de l'entreprise (pour la facture)." },
                },
                {
                  name: "siren",
                  type: "text",
                  label: "SIREN",
                  admin: { width: "50%", placeholder: "9 chiffres" },
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "siret",
                  type: "text",
                  label: "SIRET",
                  admin: { width: "50%", placeholder: "14 chiffres", description: "Établissement facturé, si différent du siège." },
                },
                {
                  name: "vatNumber",
                  type: "text",
                  label: "Numéro de TVA",
                  admin: { width: "50%", placeholder: "FR + 11 chiffres" },
                },
              ],
            },
            // Le métier (code NAF) : posé par la recherche INSEE, corrigeable ici.
            // Le stratège publicitaire en lit la division (2 chiffres) pour voir
            // quels métiers signent — jamais le code ni la fiche elle-même.
            {
              type: "row",
              fields: [
                {
                  name: "naf",
                  type: "text",
                  label: "Code NAF",
                  validate: (value: unknown) =>
                    !value || isNafCode(value) || "Code inconnu de la NAF rév. 2 (ex. 43.22A).",
                  admin: { width: "50%", components: { Field: "/modules/partner/admin/NafField#NafField" } },
                },
              ],
            },
            // Libellé recalculé depuis le code, source posée par le geste (setNaf).
            { name: "nafLabel", type: "text", label: "Activité (NAF)", admin: { hidden: true } },
            {
              name: "nafSource",
              type: "select",
              label: "Source du code NAF",
              options: NAF_SOURCES.map((o) => ({ label: o.label, value: o.value })),
              admin: { hidden: true },
            },
            // Identité juridique : ce qu'écrit l'en-tête du contrat (« LA SOCIÉTÉ
            // X, SAS au capital de …, représentée par … »). Préremplie par
            // l'INSEE quand c'est possible, complétée par le client dans son
            // espace (étape « Votre entreprise ») ou par TIM ici.
            {
              type: "row",
              fields: [
                {
                  name: "legalForm",
                  type: "select",
                  label: "Forme sociale",
                  options: LEGAL_FORMS.map((f) => ({ label: `${f.short} — ${f.label}`, value: f.value })),
                  admin: { width: "34%" },
                },
                {
                  name: "shareCapital",
                  type: "number",
                  label: "Capital social (€)",
                  min: 0,
                  admin: { width: "33%" },
                },
                {
                  name: "rcsCity",
                  type: "text",
                  label: "Ville du RCS",
                  admin: { width: "33%", placeholder: "Lyon", description: "Greffe d'immatriculation." },
                },
              ],
            },
            {
              type: "row",
              fields: [
                { name: "representativeFirstName", type: "text", label: "Représentant — prénom", admin: { width: "33%" } },
                { name: "representativeLastName", type: "text", label: "Représentant — nom", admin: { width: "33%" } },
                {
                  name: "representativeRole",
                  type: "text",
                  label: "Qualité du représentant",
                  admin: { width: "34%", placeholder: "Gérant, Président…" },
                },
              ],
            },
            {
              type: "row",
              fields: [
                { name: "billingAddress", type: "text", label: "Adresse de facturation", admin: { width: "50%" } },
                {
                  name: "billingAddressComplement",
                  type: "text",
                  label: "Complément (facturation)",
                  admin: { width: "50%" },
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "phone",
                  type: "text",
                  label: "Numéro de téléphone",
                  validate: validatePhone,
                  admin: { width: "50%", placeholder: "+33 6 12 34 56 78" },
                },
                // Le même numéro en chiffres nationaux (« 0650461234 »), pour
                // le retrouver en tapant « 065046 » ou « 06 50 46 » — tenu par
                // setPhoneDigits, jamais saisi.
                { name: "phoneDigits", type: "text", index: true, admin: { hidden: true } },
                {
                  name: "recipient",
                  type: "text",
                  label: "Destinataire",
                  admin: { width: "50%", description: "Nom du destinataire de la facture (optionnel)." },
                },
              ],
            },
            { name: "billingRemarks", type: "textarea", label: "Remarques", admin: { description: "Optionnel." } },
          ],
        },
        // ── Documents : tout ce qui se rattache à la fiche ──────────────────
        // Toujours visible, contrairement au contrat ou au dossier : une pièce
        // arrive à n'importe quel moment de la relation, y compris avant
        // qu'elle n'ait un contrat — un devis reçu, un plan, un échange scanné.
        //
        // Le contrat signé garde sa place dans « Contrat client » : c'est une
        // pièce qui a un rôle, pas un document parmi d'autres, et le déplacer
        // ici le noierait.
        {
          label: "Documents",
          fields: [
            documentsField({
              description:
                "Pièces rattachées à cette opportunité : devis, plan, compte rendu, " +
                "échange scanné. Elles restent internes à TIM — le client ne les voit " +
                "pas dans son espace, et elles ne partent dans aucun e-mail. " +
                "Elles sont conservées aussi longtemps que la fiche.",
            }),
          ],
        },
      ],
    },
    {
      name: "history",
      type: "array",
      label: "Historique des montants",
      admin: { hidden: true }, // stocké ; affiché via PartnerClientHistory
      fields: [
        { name: "at", type: "date" }, // 1er du mois concerné
        { name: "totalLicences", type: "number" },
        { name: "caHT", type: "number" },
        // Payé à l'année : caHT est après −10 % (16/11/2026). Stocké, sinon chaque enregistrement croirait à un changement.
        { name: "annual", type: "checkbox" },
        { name: "commissionRate", type: "number" },
        { name: "commission", type: "number" },
        { name: "detail", type: "json" }, // [{ key, label, qty, price, subtotal }]
        /**
         * Tampon Pennylane du mois : début de l'abonnement, licences conformes,
         * date du constat (PennylaneStamp, lib/billing-check). Écrit par le hook
         * et la validation depuis le début, mais absent du schéma jusqu'au
         * 05/11/2026 — Payload l'écartait donc à chaque enregistrement : le
         * début de facturation retombait sur la date de contrat quand Pennylane
         * n'était pas en cache, et l'historique n'affichait aucun constat passé.
         */
        { name: "pennylane", type: "json" },
        /**
         * Validation mensuelle (écran Rapprochement) : quelqu'un a constaté
         * que la fiche et l'abonnement Pennylane disent la même chose pour la
         * facture de ce mois. Sans elle, la ligne n'est qu'un attendu.
         */
        { name: "validatedAt", type: "date" },
        { name: "validatedBy", type: "relationship", relationTo: "users" },
        { name: "invoiceDate", type: "date" }, // la facture visée (ISO jour)
      ],
    },

    // ─── Barre latérale (fixe à droite) ──────────────────────────────────────
    // « Où en est-on avec ce client ? » — la question qu'on se pose en ouvrant
    // la fiche, répondue en haut de la barre latérale : statut de la phase de
    // test, dates, avancement, étape en cours (ou bouton pour en démarrer une).
    {
      name: "journeyBox",
      type: "ui",
      admin: {
        position: "sidebar",
        components: { Field: "/modules/marketing/admin/ClientJourneyBox#ClientJourneyBox" },
      },
    },
    // Le parcours « Formation », facultatif : sous le parcours principal, parce
    // qu'il le complète sans le remplacer (il ne touche pas au statut).
    {
      name: "trainingBox",
      type: "ui",
      admin: {
        position: "sidebar",
        components: { Field: "/modules/training/admin/ClientTrainingBox#ClientTrainingBox" },
      },
    },
    /**
     * Sous l'encart de phase de test, parce que c'est à SA question que ce
     * bouton répond : ouvrir un espace au client sans lui déclencher les quatre
     * semaines de séquence. Les deux gestes se lisent l'un après l'autre.
     */
    {
      name: "openPortalButton",
      type: "ui",
      admin: {
        position: "sidebar",
        condition: canOpenPortal,
        components: { Field: "/modules/marketing/admin/OpenPortalButton#OpenPortalButton" },
      },
    },
    // Récap LIVE (total licences, CA HT, remise conseillée, commission) →
    // toujours cohérent avec le tableau, sans attendre l'enregistrement.
    {
      name: "summaryBox",
      type: "ui",
      admin: {
        position: "sidebar",
        components: { Field: "/modules/partner/admin/PartnerCommissionBox#PartnerCommissionBox" },
      },
    },
    { name: "notes", type: "textarea", label: "Notes", admin: { position: "sidebar" } },

    // Totaux STOCKÉS par le hook (reporting / colonnes de liste), non affichés
    // dans le formulaire (le récap ci-dessus est la source visible, en direct).
    { name: "totalLicences", type: "number", admin: { hidden: true } },
    // `caPaye` sert de COLONNE (fiche partenaire, liste clients) : il ne peut donc
    // pas être `hidden` (Payload exclut les champs cachés des colonnes) — on le
    // sort du formulaire avec un composant vide à la place du champ.
    {
      name: "caPaye",
      type: "number",
      label: "CA / mois",
      admin: {
        components: {
          Field: "/modules/partner/admin/HiddenControl#HiddenControl",
          Cell: "/modules/partner/admin/MoneyCell#MoneyCell",
        },
      },
    },
    // Commission mensuelle du partenaire sur CE client — VIRTUELLE : calculée à
    // la lecture depuis le taux de la fiche partenaire, donc jamais désynchronisée
    // si le taux change (les montants stockés le sont dans `history`, figés).
    {
      name: "commissionMonthly",
      type: "number",
      label: "Commission / mois",
      virtual: true,
      admin: {
        components: {
          Field: "/modules/partner/admin/HiddenControl#HiddenControl",
          Cell: "/modules/partner/admin/MoneyCell#MoneyCell",
        },
      },
      hooks: { afterRead: [computeCommissionMonthly] },
    },
    { name: "caBrut", type: "number", admin: { hidden: true } },
    { name: "discountPct", type: "number", admin: { hidden: true } },
    // Rang de tri dérivé de `clientStatus` (0 = actif). Stocké/indexé pour trier
    // « actifs en premier » côté BDD — voir setStatusRank + defaultSort.
    { name: "statusRank", type: "number", index: true, admin: { hidden: true } },
  ],
};
