import path from "path";
import { fileURLToPath } from "url";

import { postgresAdapter } from "@payloadcms/db-postgres";
import { nodemailerAdapter } from "@payloadcms/email-nodemailer";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { vercelBlobStorage } from "@payloadcms/storage-vercel-blob";
import { fr } from "@payloadcms/translations/languages/fr";
import { buildConfig } from "payload";

import { Users } from "./core/collections/Users";
import { Media } from "./core/collections/Media";
import { EmailSuppressions } from "./core/collections/EmailSuppressions";
import { ApiAlerts } from "./core/collections/ApiAlerts";
import { Appearance } from "./core/globals/Appearance";
import { Platforms } from "./modules/editorial/collections/Platforms";
import { FeatureCategories } from "./modules/editorial/collections/FeatureCategories";
import { Features } from "./modules/editorial/collections/Features";
import { Parcours } from "./modules/editorial/collections/Parcours";
import { Articles } from "./modules/editorial/collections/Articles";
import { ArticleThemes } from "./modules/editorial/collections/ArticleThemes";
import { ArticleRuleProposals, ArticleRuleVersions } from "./modules/editorial/collections/ArticleRules";
import { CompetitorSnapshots } from "./modules/editorial/collections/CompetitorSnapshots";
import { SeoKeywords } from "./modules/editorial/collections/SeoKeywords";
import { SeoMarket } from "./modules/editorial/globals/SeoMarket";
import { JobSheets } from "./modules/editorial/collections/JobSheets";
import { Partners } from "./modules/partner/collections/Partners";
import { PartnerClients } from "./modules/partner/collections/PartnerClients";
import { ClientActivities } from "./modules/partner/collections/ClientActivities";
import { EmailTemplates } from "./modules/partner/collections/EmailTemplates";
import { ClientContacts } from "./modules/partner/collections/ClientContacts";
import { PointTransactions } from "./modules/partner/collections/PointTransactions";
import { Missions } from "./modules/partner/collections/Missions";
import { MissionSubmissions } from "./modules/partner/collections/MissionSubmissions";
import { Rewards } from "./modules/partner/collections/Rewards";
import { RewardOrders } from "./modules/partner/collections/RewardOrders";
import { Tickets } from "./modules/support/collections/Tickets";
import { Developments } from "./modules/dev/collections/Developments";
import { DevStatuses } from "./modules/dev/collections/DevStatuses";
import { Integrations } from "./modules/dev/collections/Integrations";
import { DevAnnounceEmail } from "./modules/dev/globals/DevAnnounceEmail";
import { AdAccounts } from "./modules/ads/collections/AdAccounts";
import { AdCampaigns } from "./modules/ads/collections/AdCampaigns";
import { AdMetricsDaily } from "./modules/ads/collections/AdMetricsDaily";
import { AdObjects } from "./modules/ads/collections/AdObjects";
import { AdAlerts } from "./modules/ads/collections/AdAlerts";
import { AdTests } from "./modules/ads/collections/AdTests";
import { AdConversions } from "./modules/ads/collections/AdConversions";
import { GoogleAdsConversions } from "./modules/ads/collections/GoogleAdsConversions";
import { OpenAiAdsConversions } from "./modules/ads/collections/OpenAiAdsConversions";
import { AdQuestions } from "./modules/ads/collections/AdQuestions";
import { AiTeamMembers } from "./modules/ai-team/collections/AiTeamMembers";
import { AiTeamMessages } from "./modules/ai-team/collections/AiTeamMessages";
import { AiTeamMethods } from "./modules/ai-team/collections/AiTeamMethods";
import { AiTeamObjectives } from "./modules/ai-team/collections/AiTeamObjectives";
import { AiTeamAudits } from "./modules/ai-team/collections/AiTeamAudits";
import { AiTeamCompetitorMaps } from "./modules/ai-team/collections/AiTeamCompetitorMaps";
import { AiTeamAiAnswers } from "./modules/ai-team/collections/AiTeamAiAnswers";
import { AiTeamSocialAccounts } from "./modules/ai-team/collections/AiTeamSocialAccounts";
import { AiTeamNotes } from "./modules/ai-team/collections/AiTeamNotes";
import { AiTeamGoals } from "./modules/ai-team/collections/AiTeamGoals";
import { AiTeamActions } from "./modules/ai-team/collections/AiTeamActions";
import { AiTeamBrief } from "./modules/ai-team/globals/AiTeamBrief";
import { AiTeamRequests } from "./modules/ai-team/collections/AiTeamRequests";
import { AiTeamSnapshots } from "./modules/ai-team/collections/AiTeamSnapshots";
import { AdsSettings } from "./modules/ads/globals/AdsSettings";
import { AdsBrandKit } from "./modules/ads/globals/AdsBrandKit";
import { AdMedia } from "./modules/ads/collections/AdMedia";
import { AdFacts } from "./modules/ads/collections/AdFacts";
import { AdAiUsage } from "./modules/ads/collections/AdAiUsage";
import { AdAgentRuns } from "./modules/ads/collections/AdAgentRuns";
import { AdAgents } from "./modules/ads/collections/AdAgents";
import { AdAgentSteps } from "./modules/ads/collections/AdAgentSteps";
import { AdDecisions } from "./modules/ads/collections/AdDecisions";
import { AdCompetitors } from "./modules/ads/collections/AdCompetitors";
import { AdInstructions } from "./modules/ads/collections/AdInstructions";
import { AdRushes } from "./modules/ads/collections/AdRushes";
import { AdLearnings } from "./modules/ads/collections/AdLearnings";
import { AdsSettingsHistory } from "./modules/ads/collections/AdsSettingsHistory";
import { AdCreatives } from "./modules/ads/collections/AdCreatives";
import { SupportConnectionsGlobal } from "./core/globals/SupportConnections";
import { TeamEmails, seedTeamEmails } from "./core/globals/TeamEmails";
import { ExpenseCategories } from "./modules/analytics/globals/ExpenseCategories";
import { Forms } from "./modules/forms/collections/Forms";
import { FormSubmissions } from "./modules/forms/collections/FormSubmissions";
import { Ga4Sends } from "./modules/analytics/collections/Ga4Sends";
import { AxonautInvoices } from "./modules/analytics/collections/AxonautInvoices";
import { Forecasts } from "./modules/analytics/collections/Forecasts";
import { VideoViews } from "./modules/analytics/collections/VideoViews";
import { MarketingJourneys } from "./modules/marketing/collections/MarketingJourneys";
import { JourneyRuns } from "./modules/marketing/collections/JourneyRuns";
import { SequenceRuns } from "./modules/marketing/collections/SequenceRuns";
import { Sequences } from "./modules/marketing/collections/Sequences";
import { MailboxConnections } from "./modules/partner/collections/MailboxConnections";
import { ClientEmployees } from "./modules/marketing/collections/ClientEmployees";
import { ClientSites } from "./modules/marketing/collections/ClientSites";
import { ClientVehicles } from "./modules/marketing/collections/ClientVehicles";
import { ClientMachines } from "./modules/marketing/collections/ClientMachines";
import { ClientPortalAccounts } from "./modules/marketing/collections/ClientPortalAccounts";
import { ElectronicSignatures } from "./modules/partner/collections/ElectronicSignatures";
import { ClientContracts } from "./modules/partner/collections/ClientContracts";
import { CalendarConnections } from "./modules/marketing/collections/CalendarConnections";
import { PresentationBookings } from "./modules/marketing/collections/PresentationBookings";
import { BookingTypes } from "./modules/booking/collections/BookingTypes";
import { Bookings } from "./modules/booking/collections/Bookings";
import { MassEmailCampaigns } from "./modules/marketing/collections/MassEmailCampaigns";
import { EmailDesigns } from "./modules/marketing/collections/EmailDesigns";
import { seedJourneys } from "./modules/marketing/lib/seed";
import { ContractSettings, seedContractSettings } from "./modules/partner/globals/ContractSettings";
import { TimUsersImport } from "./modules/partner/globals/TimUsersImport";
import { Trainings } from "./modules/training/collections/Trainings";
import { TrainingDays } from "./modules/training/collections/TrainingDays";
import { TrainingSessions } from "./modules/training/collections/TrainingSessions";
import { TrainingSettings, seedTrainingSettings } from "./modules/training/globals/TrainingSettings";
import { CompanySettings, seedCompanySettings } from "./core/globals/CompanySettings";
import { seedForms } from "./modules/forms/lib/seed";
import { seedSequences } from "./modules/marketing/lib/sequence-seed";
import { seedDevStatuses } from "./modules/dev/lib/seed";
import { seedAiTeam } from "./modules/ai-team/lib/seed";
import {
  hideUnlessAdmin,
  hideUnlessMetier,
  hideUnlessSupport,
  hideUnlessUtilisateur,
} from "./core/access";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

/**
 * Masquage du menu par rôle (`admin.hidden`), centralisé ici plutôt que répliqué
 * dans chaque collection. La sécurité réelle vit dans l'access control de chaque
 * collection (Phase 3) ; ceci ne fait que filtrer le menu/URL selon le rôle.
 * CustomNav respecte automatiquement ce masquage via `visibleEntities`.
 */
const ROLE_NAV_HIDDEN: Record<string, (args: { user?: unknown }) => boolean> = {
  // Éditorial + Système : admins uniquement
  features: hideUnlessAdmin,
  "feature-categories": hideUnlessAdmin,
  platforms: hideUnlessAdmin,
  parcours: hideUnlessAdmin,
  media: hideUnlessAdmin,
  users: hideUnlessAdmin,
  // Partenaires — la fiche « Partenaires » (Comptes) est réservée à l'admin et au
  // partenaire-MÉTIER ; masquée pour le partenaire-utilisateur (il n'administre pas
  // de comptes). L'accès data à sa propre fiche (ownPartnerRecord) reste inchangé.
  partners: hideUnlessMetier,
  "partner-clients": hideUnlessMetier,
  // Le partenaire-utilisateur voit les CATALOGUES (missions, récompenses) — ce
  // sont ses écrans d'action. Les collections de suivi qui en découlent
  // (soumissions, commandes) sont des tables de traitement pour TIM : leur état
  // lui est déjà rendu là où il compte pour lui, dans le catalogue et sur son
  // accueil. Les lui montrer exposerait des écrans de gestion sans usage.
  missions: hideUnlessUtilisateur,
  "mission-submissions": hideUnlessAdmin,
  rewards: hideUnlessUtilisateur,
  "reward-orders": hideUnlessAdmin,
  // Support
  tickets: hideUnlessSupport,
  // Suivi des développements : outil de pilotage interne, admin seul (l'access
  // control de chaque collection le refuse déjà aux autres rôles).
  developments: hideUnlessAdmin,
  "dev-statuses": hideUnlessAdmin,
  // Marketing — les phases de test se pilotent à deux (partenaire-métier +
  // admin) ; le MODÈLE de parcours reste un réglage TIM, donc admin seul.
  "journey-runs": hideUnlessMetier,
  "sequence-runs": hideUnlessAdmin,
  sequences: hideUnlessAdmin,
  "mailbox-connections": hideUnlessAdmin,
  "marketing-journeys": hideUnlessAdmin,
  // Formulaires du site vitrine : réglage et données publics de TIM, pas d'un
  // partenaire. Les soumissions portent en outre les coordonnées de prospects
  // qui n'appartiennent à aucun apporteur.
  forms: hideUnlessAdmin,
  "form-submissions": hideUnlessAdmin,
  "email-suppressions": hideUnlessAdmin,
  // Publicité : pilotage interne des campagnes payantes, admin seul (D1).
  "ad-accounts": hideUnlessAdmin,
  "ad-campaigns": hideUnlessAdmin,
  "ad-metrics-daily": hideUnlessAdmin,
  "ad-media": hideUnlessAdmin,
  "ad-facts": hideUnlessAdmin,
  "ad-ai-usage": hideUnlessAdmin,
  "ad-creatives": hideUnlessAdmin,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const applyRoleNavVisibility = (cols: any[]): any[] =>
  cols.map((c) =>
    c.slug in ROLE_NAV_HIDDEN
      ? { ...c, admin: { ...(c.admin ?? {}), hidden: ROLE_NAV_HIDDEN[c.slug] } }
      : c,
  );

/**
 * Bouton « ← <Liste> » en tête des contrôles de CHAQUE fiche. Injecté ici plutôt
 * que déclaré dans les 14 collections : un seul endroit, et toute collection
 * ajoutée plus tard en hérite sans y penser. Le composant déduit la collection et
 * son libellé du contexte, et s'efface si la liste est masquée pour ce rôle.
 * Placé en TÊTE des contrôles existants (SmartSaveButton, modals…), qu'il préserve.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const withBackToList = (cols: any[]): any[] =>
  cols.map((c) => {
    const admin = c.admin ?? {};
    const components = admin.components ?? {};
    const edit = components.edit ?? {};
    return {
      ...c,
      admin: {
        ...admin,
        components: {
          ...components,
          edit: {
            ...edit,
            beforeDocumentControls: [
              "/admin/components/BackToListButton#BackToListButton",
              ...(edit.beforeDocumentControls ?? []),
            ],
          },
        },
      },
    };
  });

export default buildConfig({
  // Collection qui porte l'authentification du back-office.
  // API Payload isolée sous /payload-api pour ne pas entrer en collision avec
  // les routes /api/* du front (app/(frontend)/api/*).
  routes: { api: "/payload-api" },

  admin: {
    user: Users.slug,
    // Fond blanc systématique (aligné sur le front), pas de thème sombre.
    theme: "light",
    // Onglet du navigateur : l'« icône seule » d'Apparence, servie par une
    // route (les métadonnées de l'admin sont statiques — voir api/favicon).
    meta: { icons: [{ rel: "icon", url: "/api/favicon" }] },
    // Avatar du compte = photo de profil (champ `avatar` de Users) si présente,
    // sinon initiale. Voir admin/graphics/Avatar.tsx.
    avatar: { Component: "/admin/graphics/Avatar#default" },
    // Résolution des composants admin custom (logo/icône) depuis la racine.
    importMap: { baseDir: dirname },
    components: {
      // Pose une classe de rôle sur <body> (tim-is-admin / tim-not-admin) pour
      // piloter en CSS les éléments sans visibilité par rôle (onglet API, action
      // « Créer un » des contrôles de document). Voir admin/providers/.
      providers: [
        "/admin/providers/RoleBodyClass#default",
        // Clic sur toute la largeur d'une ligne de liste → ouvre la fiche.
        "/admin/providers/RowClick#default",
        // Icône devant chaque onglet de fiche (reconnue par son libellé).
        "/admin/providers/TabIcons#default",
        // L'assistant : bulle en bas à droite, ce qu'il reste à faire, en messages.
        "/admin/providers/Assistant#default",
      ],
      graphics: {
        Logo: "/admin/graphics/Logo#Logo",
        Icon: "/admin/graphics/Icon#Icon",
      },
      // Écran de connexion : attributs que les gestionnaires de mots de passe
      // attendent, et bouton pour relire ce qu'on tape. Voir admin/login/.
      afterLogin: ["/admin/login/LoginEnhancements#default"],
      // Menu latéral custom : groupes à 2 niveaux (sous-groupes repliables),
      // structure définie dans admin/nav/nav-structure.ts.
      Nav: "/admin/nav/CustomNav#default",
      // Barre du haut : switcher de partenaire (recherche + bascule de contexte)
      // + cloche de notifications (compteur + popover) + compte. La cloche
      // remplace l'ancien raccourci « Notifications » du menu (retiré).
      // + le feu d'artifice d'un objectif atteint (équipe IA, 16/11/2026), sur toutes les pages, pour la direction.
      header: ["/admin/header/PartnerSwitcher#default", "/modules/ai-team/admin/GoalCelebration#default"],
      views: {
        // Tableau de bord custom (remplace la page d'accueil /admin). Métriques
        // par compartiment + graphiques — voir admin/dashboard/.
        dashboard: {
          Component: "/admin/dashboard/DashboardView#default",
        },
        // Page « Notifications » complète (boîte de réception des tickets à traiter).
        notifications: {
          Component: "/modules/support/admin/NotificationsView#default",
          path: "/notifications",
          exact: true,
          meta: { title: "Notifications" },
        },
        // Écran « Facturation » : les licences saisies sur chaque fiche face à
        // l'abonnement Pennylane — voir modules/partner/admin/BillingCheckView.
        // Connexions du support (Système) : état des variables, test, notes.
        // Modèles d'e-mail des développements : la liste, chaque modèle
        // s'ouvre sur son réglage — voir modules/dev/admin/DevEmailTemplatesView.
        devModelesEmail: {
          Component: "/modules/dev/admin/DevEmailTemplatesView#default",
          path: "/dev/modeles-email",
          exact: true,
          meta: { title: "Modèles d'e-mail" },
        },
        // Partenaires › Import utilisateurs TIM — voir modules/partner/admin/TimUsersImportView.
        importUtilisateurs: {
          Component: "/modules/partner/admin/TimUsersImportView#default",
          path: "/import-utilisateurs",
          exact: true,
          meta: { title: "Import des utilisateurs TIM" },
        },
        connexionsSupport: {
          Component: "/admin/connections/SupportConnectionsView#default",
          path: "/connexions-support",
          exact: true,
          meta: { title: "Connexions du support" },
        },
        // Marketing › E-mail de masse : un message, une liste d'adresses, un
        // e-mail par personne — voir modules/marketing/admin/MassEmailView.
        // L'éditeur de designs d'e-mail (03/12/2026) — voir modules/marketing/admin/EmailDesigner.
        emailsDeMasseDesign: {
          Component: "/modules/marketing/admin/EmailDesignerView#default",
          path: "/emails-de-masse/design",
          exact: true,
          meta: { title: "Design d'e-mail" },
        },
        emailsDeMasse: {
          Component: "/modules/marketing/admin/MassEmailView#default",
          path: "/emails-de-masse",
          exact: true,
          meta: { title: "E-mail de masse" },
        },
        facturation: {
          Component: "/modules/partner/admin/BillingCheckView#default",
          path: "/facturation",
          exact: true,
          meta: { title: "Rapprochement" },
        },
        // Analyses : une page par sujet, graphiques et tableaux — voir
        // modules/analytics/. Facturation, pipeline, acquisition, support,
        // développements, partenaires.
        analysesFacturation: {
          Component: "/modules/analytics/admin/BillingView#default",
          path: "/analyses/facturation",
          exact: true,
          meta: { title: "Analyses · Facturation" },
        },
        // Le prévisionnel : scénarios enregistrés, recalculés sur les données réelles (14/12/2026).
        analysesPrevisionnel: {
          Component: "/modules/analytics/admin/ForecastView#default",
          path: "/analyses/previsionnel",
          exact: true,
          meta: { title: "Analyses · Prévisionnel" },
        },
        analysesPipeline: {
          Component: "/modules/analytics/admin/PipelineView#default",
          path: "/analyses/pipeline",
          exact: true,
          meta: { title: "Analyses · Clients & pipeline" },
        },
        // Publicité › À valider — la file de validation des créas (ValidationQueueView).
        publiciteAValider: {
          Component: "/modules/ads/admin/ValidationQueueView#default",
          path: "/publicite/a-valider",
          exact: true,
          meta: { title: "Publicité · À valider" },
        },
        // Publicité › Tableau de bord — voir modules/ads/admin/AdsDashboardView.
        publicite: {
          Component: "/modules/ads/admin/AdsDashboardView#default",
          path: "/publicite",
          exact: true,
          meta: { title: "Publicité" },
        },
        analysesAcquisition: {
          Component: "/modules/analytics/admin/AcquisitionView#default",
          path: "/analyses/acquisition",
          exact: true,
          meta: { title: "Analyses · Acquisition" },
        },
        // Équipe IA : l'organigramme des agents, réservé à la direction (modules/ai-team).
        equipeIa: {
          Component: "/modules/ai-team/admin/TeamView#default",
          path: "/equipe-ia",
          exact: true,
          meta: { title: "Équipe IA" },
        },
        // Mes tâches : tout ce que la direction a à faire, le seul endroit où elle coche (modules/ai-team, 16/11/2026).
        mesTaches: {
          Component: "/modules/ai-team/admin/MyTasksView#default",
          path: "/mes-taches",
          exact: true,
          meta: { title: "Mes tâches" },
        },
        // La feuille de route de l'équipe IA : objectifs à horizon, actions et résultats (modules/ai-team).
        feuilleDeRoute: {
          Component: "/modules/ai-team/admin/RoadmapView#default",
          path: "/feuille-de-route",
          exact: true,
          meta: { title: "Feuille de route" },
        },
        analysesSeoGeo: {
          Component: "/modules/analytics/admin/SeoView#default",
          path: "/analyses/seo-geo",
          exact: true,
          meta: { title: "Analyses · SEO & GEO" },
        },
        analysesVideos: {
          Component: "/modules/analytics/admin/VideosView#default",
          path: "/analyses/videos",
          exact: true,
          meta: { title: "Analyses · Vidéos" },
        },
        analysesSupport: {
          Component: "/modules/analytics/admin/SupportView#default",
          path: "/analyses/support",
          exact: true,
          meta: { title: "Analyses · Support" },
        },
        analysesDeveloppements: {
          Component: "/modules/analytics/admin/DevView#default",
          path: "/analyses/developpements",
          exact: true,
          meta: { title: "Analyses · Développements" },
        },
        analysesPartenaires: {
          Component: "/modules/analytics/admin/PartnersView#default",
          path: "/analyses/partenaires",
          exact: true,
          meta: { title: "Analyses · Partenaires" },
        },
      },
    },
  },

  // L'ordre ci-dessous pilote l'ordre des groupes dans le menu de l'admin.
  // applyRoleNavVisibility injecte le masquage par rôle (admin.hidden).
  collections: withBackToList(
    applyRoleNavVisibility([
      // Support
      Tickets,
      // Suivi des développements (ce qui est demandé, ce qui est en cours)
      Developments,
      Integrations,
      DevStatuses,
      // Features (+ leurs paramètres : catégories, plateformes)
      Features,
      FeatureCategories,
      Platforms,
      // Parcours
      Parcours,
      // Articles de la vitrine (tableau éditorial, 18/11/2026) et leurs thématiques
      Articles,
      ArticleThemes,
      // Les règles des articles, versionnées, et les recommandations mensuelles de Serge (18/11/2026)
      ArticleRuleVersions,
      ArticleRuleProposals,
      // Les fiches métier de la vitrine (étape 9, 18/11/2026)
      JobSheets,
      CompetitorSnapshots,
      SeoKeywords,
      // Partenaires
      Partners,
      PartnerClients,
      ClientContacts, // caché du menu (admin.hidden) — géré via le join de la fiche client
      // Historique des opportunités : édité depuis l'onglet « Historique » de la
      // fiche, mais listable globalement (retrouver ses tâches en cours).
      // Les deux sont CACHÉES du menu (admin.hidden) : l'historique se gère dans
      // l'onglet d'une opportunité, les modèles dans le drawer d'envoi.
      ClientActivities,
      EmailTemplates,
      PointTransactions,
      // Missions
      Missions,
      MissionSubmissions,
      // Récompenses
      Rewards,
      RewardOrders,
      // Marketing (parcours : le modèle + les phases de test en cours)
      JourneyRuns,
      MarketingJourneys,
      // Relances après une affaire perdue : les envois en cours, et leur contenu
      SequenceRuns,
      MailboxConnections,
      Sequences,
      // Formulaires du site vitrine : la définition servie au site, et ce qu'il renvoie
      Forms,
      FormSubmissions,
      // Tours de l'app mobile V2 réservés depuis la page de présentation
      PresentationBookings,
      // Les rendez-vous en ligne (comme Calendly) : les types réglables et chaque réservation (modules/booking)
      BookingTypes,
      Bookings,
      // E-mail de masse : la trace de chaque envoi, clé des statistiques Brevo
      MassEmailCampaigns,
      EmailDesigns,
      // Les étapes commerciales renvoyées à GA4 (plan de mesure) : une ligne par opportunité et par étape
      Ga4Sends,
      VideoViews,
      // Les factures Axonaut (janvier 2025 à septembre 2026), le passé de « Analyses → Facturation »
      AxonautInvoices,
      Forecasts,
      // Publicité : comptes connectés, campagnes lues chez les régies, chiffres du jour
      AdCampaigns,
      AdCreatives,
      AdAccounts,
      AdMetricsDaily,
      AdObjects,
      AdAlerts,
      AdTests,
      AdConversions,
      GoogleAdsConversions,
      OpenAiAdsConversions,
      AdQuestions,
      // Équipe IA : les agents incarnés (nom, visage, chef) — réservée à la direction.
      AiTeamMembers,
      // La conversation de la direction avec les chefs (écrite par le serveur seul).
      AiTeamMessages,
      // La méthode de chaque agent, réécrite après sa veille web de la semaine.
      AiTeamMethods,
      // Les objectifs de la semaine fixés à la direction (équipe SEO/GEO), à cocher.
      AiTeamObjectives,
      // Les audits du site vitrine par l'analyste SEO/GEO.
      AiTeamAudits,
      // Les plans de site des concurrents, photographiés chaque semaine (sans IA).
      AiTeamCompetitorMaps,
      AiTeamAiAnswers,
      // Les comptes de réseaux branchés pour Cléo (jetons chiffrés).
      AiTeamSocialAccounts,
      AiTeamNotes,
      AiTeamGoals,
      AiTeamActions,
      // Les demandes des chefs à la direction (« à faire » ou « question »).
      AiTeamRequests,
      // La photo des chiffres de chaque lundi (tendances, avant / après des recommandations).
      AiTeamSnapshots,
      AdMedia,
      AdFacts,
      AdAiUsage,
      // Agent de campagne : passages, arbre d'agents, étapes, journal, concurrents suivis
      AdAgentRuns,
      AdAgents,
      AdAgentSteps,
      AdDecisions,
      AdCompetitors,
      AdInstructions,
      AdLearnings,
      AdRushes,
      AdsSettingsHistory,
      // Adresses qui ne reçoivent plus d'envoi commercial — transverse à tous
      // les modules, d'où sa place à côté des collections système.
      EmailSuppressions,
      // Les API en panne (paiement, accès, échecs répétés) : bandeau des Connexions et e-mail d'alerte.
      ApiAlerts,
      // Dossier de démarrage — cachées du menu (admin.hidden), gérées via les
      // champs `join` de l'onglet « Dossier de démarrage » de la fiche client.
      ClientEmployees,
      ClientSites,
      ClientVehicles,
      ClientMachines,
      // Espace client : le compte de connexion + les accès applicatifs de test.
      ClientPortalAccounts,
      ElectronicSignatures,
      ClientContracts, // caché : géré depuis l'onglet « Signature » de la fiche
      // Parcours « Formation » (facultatif) — cachés : gérés depuis l'encart de la fiche.
      Trainings,
      TrainingDays,
      TrainingSessions,
      // Agendas connectés des partenaires (jetons OAuth chiffrés).
      CalendarConnections,
      // Système
      Media,
      Users,
    ]),
  ),

  // Back-office en français uniquement.
  i18n: {
    supportedLanguages: { fr },
    fallbackLanguage: "fr",
    // Surcharge des libellés « genrés » de Payload (« un(e) nouveau ou nouvelle »,
    // « Créé(e) », « Aucun(e) »…) → une seule forme (masculin singulier), plus
    // lisible. Deep-mergé sur les traductions fr ; le reste est inchangé.
    translations: {
      fr: {
        fields: {
          addNew: "Ajouter",
          addNewLabel: "Ajouter un {{label}}",
          chooseFromExisting: "Choisir parmi les existants",
          chooseLabel: "Choisir un {{label}}",
          newLabel: "Nouveau {{label}}",
          uploadNewLabel: "Téléverser un {{label}}",
        },
        general: {
          created: "Créé",
          createdAt: "Créé le",
          // Libellé du bouton d'ajout des listes : « Ajouter », plus court et
          // identique partout (le nom de la collection est déjà en titre).
          // `createNewLabel` reste explicite : il sert d'intitulé accessible du
          // bouton et de texte visible sur les écrans « aucun résultat ».
          createNew: "Ajouter",
          createNewLabel: "Ajouter un {{label}}",
          creatingNewLabel: "Création d'un {{label}}",
          // Cellule sans donnée → visuellement RIEN (au lieu de « <Pas de X> »).
          // ⚠️ NE PAS mettre "" : la résolution i18n de Payload fait `translation ||
          // key`, donc une chaîne vide retombe sur la clé brute « general:noLabel »
          // (affichée telle quelle dans les cellules). Une espace insécable est
          // « truthy » → elle est renvoyée telle quelle et la cellule reste blanche.
          noLabel: " ",
          deletedSuccessfully: "Supprimé avec succès.",
          descending: "Descendant",
          newLabel: "Nouveau {{label}}",
          none: "Aucun",
          noResults:
            "Aucun {{label}} trouvé. Soit aucun {{label}} n'existe encore, soit aucun ne correspond aux filtres que vous avez spécifiés ci-dessus",
          successfullyCreated: "{{label}} créé avec succès.",
          successfullyDuplicated: "{{label}} dupliqué avec succès.",
          titleDeleted: '{{label}} "{{title}}" supprimé avec succès.',
        },
        version: {
          aboutToRestoreGlobal:
            "Vous êtes sur le point de restaurer le {{label}} global à l'état où il se trouvait le {{versionDate}}.",
          noRowsFound: "Aucun {{label}} trouvé",
          restoredSuccessfully: "Restauré avec succès.",
        },
      },
    },
  },

  // E-mails transactionnels via Brevo (SMTP). Repli console si non configuré.
  email: process.env.BREVO_SMTP_KEY
    ? nodemailerAdapter({
        defaultFromAddress: process.env.EMAIL_FROM || "support@tim-management.co",
        defaultFromName: process.env.EMAIL_FROM_NAME || "TIM Support",
        /**
         * NE PAS ouvrir de connexion SMTP à la construction de la config.
         *
         * Sans ce drapeau, l'adaptateur appelle `transport.verify()` — donc une
         * connexion complète au relais Brevo — à CHAQUE démarrage à froid d'une
         * fonction. Y compris pour afficher une page qui n'envoie rien : la
         * config est construite dès qu'on touche à Payload. Cela ajoute la
         * latence d'un aller-retour SMTP au premier visiteur de chaque instance.
         *
         * Et ce contrôle ne protège de rien : son échec est seulement écrit dans
         * la console par l'adaptateur, l'application démarre quand même. Les
         * envois, eux, sont déjà protégés là où ça compte — try/catch et délais
         * courts ci-dessous, qui font échouer vite et journalisent.
         */
        skipVerify: true,
        transportOptions: {
          host: process.env.BREVO_SMTP_HOST || "smtp-relay.brevo.com",
          port: Number(process.env.BREVO_SMTP_PORT || 587),
          auth: {
            user: process.env.BREVO_SMTP_USER || "",
            pass: process.env.BREVO_SMTP_KEY,
          },
          /**
           * ÉCHOUER VITE plutôt qu'attendre.
           *
           * Sans ces trois valeurs, nodemailer applique ses défauts : 30 s pour
           * l'accueil du serveur, 120 s pour la connexion et 600 s pour le
           * socket. Un envoi qui traîne — relais qui régule, sortie SMTP
           * ralentie côté serverless — bloquait donc la requête qui l'avait
           * déclenché jusqu'à DIX MINUTES sans jamais échouer. C'est ce qui
           * faisait qu'une validation d'étape mettait 5 à 10 minutes.
           *
           * Dix secondes suffisent : le relais Brevo répond en moins de 100 ms
           * quand il va bien. Au-delà, mieux vaut une erreur journalisée qu'un
           * écran figé.
           */
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 15_000,
        },
      })
    : undefined,

  // Éditeur de texte riche par défaut (pour l'éditorial à venir).
  editor: lexicalEditor(),

  // Backfill unique : calcule chemin (pathTitle) + clé de tri (sortKey) des
  // catégories existantes créées avant ces champs. Ne réécrit que celles dont
  // le sortKey manque → une seule passe, puis no-op aux démarrages suivants.
  onInit: async (payload) => {
    try {
      const all = await payload.find({
        collection: "feature-categories",
        limit: 2000,
        depth: 0,
        pagination: false,
        overrideAccess: true,
      });
      const todo = all.docs.filter((d) => !(d as { sortKey?: string }).sortKey);
      for (const cat of todo) {
        await payload.update({
          collection: "feature-categories",
          id: cat.id,
          data: {}, // déclenche les hooks beforeChange (pathTitle + sortKey)
          depth: 0,
          overrideAccess: true,
        });
      }
      if (todo.length) {
        payload.logger.info(`[features] ${todo.length} catégorie(s) réindexée(s) (chemin + tri).`);
      }
    } catch (err) {
      payload.logger.error(`[features] réindexation des catégories échouée : ${err}`);
    }

    // Crée le modèle de parcours « Phase de test » s'il n'existe pas encore.
    // Idempotent : ne réécrit jamais un parcours existant (cf. seedJourneys).
    await seedJourneys(payload);
    // Le modèle du contrat SaaS, s'il n'est pas encore en base.
    await seedContractSettings(payload);
    // Le programme type de formation, tiré des parcours éditoriaux s'il est vide.
    await seedTrainingSettings(payload);
    // L'identité de la société (page Système → Entreprise), si elle est vide.
    await seedCompanySettings(payload);
    // Les e-mails d'équipe du registre absents du réglage, avec leurs rôles par défaut.
    await seedTeamEmails(payload);

    // Idem pour les formulaires du site vitrine (cf. seedForms).
    await seedForms(payload);

    // Idem pour les séquences de relance et leurs messages (cf. seedSequences).
    await seedSequences(payload);

    // Colonnes de départ du suivi des développements — créées une seule fois,
    // dans une base vide (cf. modules/dev/lib/seed).
    await seedDevStatuses(payload);
    // L'équipe d'agents IA de départ — une seule fois, dans une base vide (cf. modules/ai-team/lib/seed).
    await seedAiTeam(payload);
  },

  secret: process.env.PAYLOAD_SECRET || "",

  // Types TypeScript générés à partir des collections — partagés avec le front.
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },

  // Stockage des médias sur Vercel Blob (activé dès que le token est présent ;
  // sinon repli sur le disque local en dev).
  plugins: [
    vercelBlobStorage({
      enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      // Store public → on sert les images en direct depuis le CDN Blob
      // (URL blob.vercel-storage.com) plutôt qu'en proxy via Payload.
      // Médias publicitaires : même principe (servis par le CDN), rangés à part
      // sous `ads/` — la liste, elle, reste réservée aux admins.
      collections: { media: { disablePayloadAccessControl: true }, "ad-media": { disablePayloadAccessControl: true, prefix: "ads" } },
      token: process.env.BLOB_READ_WRITE_TOKEN || "",
      /**
       * Le dépôt direct sur le CDN n'est PAS celui du plugin.
       *
       * `clientUploads` ouvrirait sa propre route de jeton, qui n'accorde
       * jamais le droit d'écraser — un fichier réenvoyé sous le même nom se
       * verrait alors renommé en base sans l'être sur le CDN, et l'image
       * deviendrait introuvable. Le projet passe donc par ses propres routes,
       * /api/media/jeton et /api/media/enregistrer, qui accordent l'écrasement
       * des deux côtés à la fois.
       */
    }),
  ],
  globals: [Appearance, SupportConnectionsGlobal, CompanySettings, ContractSettings, TrainingSettings, DevAnnounceEmail, AdsSettings, AdsBrandKit, TeamEmails, ExpenseCategories, AiTeamBrief, SeoMarket, TimUsersImport],

  db: postgresAdapter({
    // Migrations versionnées (dossier ./migrations). Le push auto est DÉSACTIVÉ :
    // dev et prod partagent la même base, donc tout changement de schéma doit
    // passer par une migration explicite (`payload migrate`), jamais par un push
    // implicite au démarrage (cf. incident de suppression de colonnes 2026-07-29).
    migrationDir: path.resolve(dirname, "migrations"),
    push: false,
    pool: {
      // À l'EXÉCUTION (fonctions Vercel), le pooler Supabase en mode TRANSACTION (port 6543) si
      // `DATABASE_POOL_URL` est posée : une connexion n'y est tenue que le temps d'une requête.
      // En mode session (5432), des dizaines de fonctions démarrées ensemble (déploiement, crons)
      // dépassaient la limite de 200 clients du pooler (« EMAXCONN », 20/11/2026, 8 h 23-8 h 25).
      // Le BUILD et les migrations (scripts/db-migrate.mjs, qui lit DATABASE_URL) restent en
      // session. Sans la variable, rien ne change.
      connectionString:
        (process.env.NEXT_PHASE !== "phase-production-build" && process.env.DATABASE_POOL_URL) || process.env.DATABASE_URL || "",
      // Supabase impose TLS ; on tolère le certificat du pooler.
      ssl: (process.env.DATABASE_POOL_URL || process.env.DATABASE_URL)?.includes("supabase")
        ? { rejectUnauthorized: false }
        : undefined,
      // Le session pooler Supabase plafonne à 15 clients : on garde une petite
      // marge et on libère vite les connexions inactives (surtout en dev, où
      // les rechargements à chaud peuvent multiplier les pools).
      //
      // Pendant un BUILD, le budget se partage entre les processus de prérendu.
      // `experimental.cpus: 2` (next.config) en borne le nombre à 2 : 6 connexions
      // chacun tiennent dans les 15, tout en évitant la file d'attente. Descendre
      // à 2 par worker faisait dépasser 60 s à des pages entières (le prérendu
      // rend PLUSIEURS pages en parallèle dans un même worker) et faisait échouer
      // le build Vercel — d'autant que la base est en Europe et le builder aux
      // États-Unis, chaque requête payant l'aller-retour.
      max: process.env.NEXT_PHASE === "phase-production-build" ? 6 : 5,
      idleTimeoutMillis: 10000,
    },
  }),

  /**
   * PAS de `sharp` — volontairement, et c'est ce qui fait marcher les GIF.
   *
   * Quand Payload dispose de sharp, il RÉ-ENCODE toute image animée qu'il
   * reçoit : il décode les cent soixante vignettes d'un GIF de démonstration
   * puis les réécrit. Deux murs se dressent alors, et aucun ne se voit :
   *
   *  - la bibliothèque plafonne l'entrée à 268 Mpx (largeur × hauteur × nombre
   *    d'images). SIX des plus gros GIF déjà en base le dépassent — ils n'y
   *    sont que parce que le script d'import les a posés sans passer par là.
   *    Par le back-office, l'envoi échouait sur « Il y a eu un problème lors du
   *    téléversement du fichier », un texte qui ne désigne rien ;
   *  - même limite levée, le ré-encodage de ces fichiers prend des MINUTES.
   *    Une fonction Vercel expire avant.
   *
   * Or ce travail n'a aucune raison d'être fait : `Media` ne déclare aucune
   * taille dérivée, ni recadrage, ni point focal — les fichiers sont servis tels
   * quels. Les dimensions, elles, sont lues par `image-size` (paquet distinct),
   * qui n'a pas besoin de décoder l'image.
   *
   * `sharp` reste installé : Next s'en sert pour l'optimisation de ses propres
   * images, et sa version reste épinglée sur la sienne (voir next.config.ts).
   */
});
