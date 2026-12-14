/**
 * Structure hiérarchique du menu de l'admin (groupes → sous-groupes repliables).
 *
 * Payload ne gère qu'un seul niveau de menu via `admin.group`. Ce fichier décrit
 * un 2ᵉ niveau : pour chaque groupe de 1er niveau (= la valeur `admin.group` d'une
 * collection), on donne l'ORDRE d'affichage sous forme d'items qui sont soit :
 *   - une chaîne = slug d'une collection, rendue directement dans le groupe ;
 *   - un objet { label, slugs } = sous-groupe repliable (clic) regroupant des
 *     collections.
 *
 * 👉 Pour réorganiser le menu, il suffit d'éditer NAV_LAYOUT ci-dessous : pas de
 *    code à toucher. Un slug non listé ici reste affiché (à la fin du groupe,
 *    dans l'ordre de Payload) → aucune collection ne disparaît du menu par
 *    oubli. Seule exception, voulue et listée : NAV_HIDDEN.
 */

export interface NavSubGroup {
  /** Titre du sous-groupe repliable (aussi la clé de mémorisation ouvert/fermé). */
  label: string;
  /** Slugs des collections rangées dans ce sous-groupe, dans l'ordre. */
  slugs: string[];
  /** Liens libres (vues custom) rendus après les collections du sous-groupe. */
  links?: NavLink[];
}

/** Lien libre vers une vue custom (hors collection). */
export interface NavLink {
  label: string;
  /** Chemin absolu, ex. « /admin/analyses/acquisition ». */
  href: string;
  /** Réservé aux admins : les autres rôles ne voient pas le lien. */
  adminOnly?: boolean;
  /** Réservé à la direction (super-admin ET direction@) : l'équipe d'agents IA. */
  directionOnly?: boolean;
  /** Pastille de compteur à côté du libellé : adresse d'API qui rend `{ count }` (rien à 0). */
  badge?: string;
}

/**
 * Collections volontairement HORS MENU : des listes brutes qu'on ouvre depuis
 * l'endroit où elles servent (un lien dans une fiche, un réglage), jamais en
 * naviguant. Elles restent accessibles par leur adresse. C'est la seule
 * exception à la règle « un slug non listé reste affiché ».
 */
export const NAV_HIDDEN = new Set([
  // Publicité : dans l'onglet « Agent » de la campagne (salle de contrôle) et « À valider ».
  "ad-agent-runs",
  "ad-decisions",
  // Publicité : lues par le tableau de bord et l'onglet « Résultats » de la campagne.
  "ad-metrics-daily",
  // Publicité : logos et polices se déposent dans le Kit de marque.
  "ad-media",
  // Publicité : ouverts depuis Garde-fous.
  "ads-settings-history",
  "ad-ai-usage",
  // Rendez-vous de la page V2 : registre technique (créneau, événement d'agenda).
  // Chaque rendez-vous se traite sur sa fiche prospect, via sa tâche datée.
  "presentation-bookings",
  // E-mail de masse : les campagnes se lisent dans l'onglet « Campagnes envoyées ».
  "mass-email-campaigns",
  // Les designs d'e-mail : ouverts depuis l'écran E-mail de masse (03/12/2026).
  "email-designs",
  // Équipe IA : la conversation avec un chef se lit sur sa fiche, dans l'organigramme.
  "ai-team-messages",
  // Équipe IA : les demandes des chefs se traitent dans « Mes tâches » (Agent › Mes tâches).
  "ai-team-requests",
  // Équipe IA (menu « Agent », 13/11/2026) : le travail des agents se lit sur leur fiche, dans
  // l'organigramme — rapports, réponses des IA, photos du lundi, plans de site des concurrents,
  // méthodes, objectifs de la semaine, comptes de réseaux. Le menu garde l'organigramme et les fiches.
  "ai-team-audits",
  "ai-team-ai-answers",
  "ai-team-snapshots",
  "ai-team-competitor-maps",
  "ai-team-methods",
  "ai-team-objectives",
  "ai-team-social-accounts",
  "ai-team-notes",
  "ai-team-goals",
  "ai-team-actions",
  // Équipe IA : la fiche produit s'ouvre par le lien « Fiche produit » du menu (sinon elle apparaissait deux fois).
  "ai-team-brief",
  // Éditorial : les recommandations de règles de Sergey arrivent dans « Mes tâches », qui y renvoie (19/11/2026).
  "article-rule-proposals",
  // Système : les API en panne se lisent dans le bandeau de Connexions du support, qui y renvoie.
  "api-alerts",
]);

/** Un item de groupe : un slug, un sous-groupe repliable, ou un lien libre. */
export type NavItem = string | NavSubGroup | NavLink;

/**
 * ORDRE des groupes de 1er niveau dans le menu.
 *
 * Sans lui, l'ordre venait de celui des collections dans `payload.config.ts` :
 * déplacer un groupe demandait de réordonner des imports, et le résultat était
 * imprévisible. Ici il se lit et se change en une ligne.
 *
 * Un groupe absent de cette liste n'est pas perdu : il s'affiche à la fin, dans
 * l'ordre de Payload — même principe que pour les slugs non listés plus bas.
 */
export const NAV_ORDER = [
  "Support",
  "Développements",
  "Partenaires",
  "Facturation",
  "Analyses",
  "Utilisateurs",
  "Éditorial",
  "Marketing",
  "Publicité",
  // Les agents IA, incarnés : visible de la seule direction (super-admin ET direction@).
  "Agent",
  "Système",
];

/**
 * Layout par groupe de 1er niveau (clé = valeur exacte de `admin.group`).
 *
 * Un groupe peut n'avoir AUCUNE collection derrière lui (« Facturation ») : il
 * n'existe que par ses liens libres. Il est alors rendu quand même, à sa place
 * dans NAV_ORDER, avec l'icône déclarée sous son libellé dans `$group-icons`
 * (nav.scss) — et disparaît si aucun de ses liens n'est visible pour le rôle.
 */
export const NAV_LAYOUT: Record<string, NavItem[]> = {
  /**
   * Rangé le 19/11/2026 : en tête, ce que la direction ouvre pour travailler (articles, fiches
   * métier, features) ; tout le reste dans « Paramètres », replié.
   */
  Éditorial: [
    // Le tableau des articles de la vitrine (18/11/2026) : publiés, en attente, prévus.
    "articles",
    // Les fiches métier de la vitrine (18/11/2026).
    "job-sheets",
    "features",
    {
      label: "Paramètres",
      // « Requêtes suivies » : la matière des agents SEO (positions, réponse IA de Google, opportunités).
      slugs: ["seo-keywords", "article-rule-versions", "article-themes", "parcours", "feature-categories", "platforms"],
    },
  ],
  /**
   * Deux objets, le même motif : un modèle qui porte le contenu, une instance
   * qui porte le calendrier. Les instances côte à côte, les modèles côte à côte
   * dans les paramètres — c'est ce qui rend la parenté lisible.
   */
  Marketing: [
    "journey-runs",
    "sequence-runs",
    "form-submissions",
    // Les rendez-vous réservés en ligne (16/11/2026) : ⚠️ = un problème à traiter (appeler le prospect).
    "bookings",
    { label: "E-mail de masse", href: "/admin/emails-de-masse", adminOnly: true },
    {
      label: "Paramètres",
      // Les modèles d'e-mail sont ici et non sous « Partenaires » : choisir les
      // mots d'un message, c'est du marketing, même quand l'envoi part d'une
      // opportunité (décision du 21/09/2026).
      slugs: ["marketing-journeys", "sequences", "forms", "email-templates", "email-suppressions"],
    },
  ],
  /**
   * Deux groupes de TÊTE distincts, et la coupure est celle du métier :
   * « Partenaires », ce qu'on ouvre pour travailler sur un dossier ;
   * « Utilisateur », le programme de points vu du partenaire.
   */
  Partenaires: ["partners", "partner-clients"],
  /**
   * Les campagnes payantes, toutes régies. Admin seul (plan Publicité, D1).
   * Trois étages (tri du 20/10/2026, « on s'y perd ») : ce qu'on travaille
   * chaque jour ; ce que l'agent lit (sa matière) ; ce qui se règle une fois.
   * Les listes brutes (passages, décisions, métriques, médias, historique,
   * dépenses IA) sont hors menu — voir NAV_HIDDEN —, ouvertes là où elles servent.
   */
  Publicité: [
    { label: "Tableau de bord", href: "/admin/publicite", adminOnly: true },
    { label: "À valider", href: "/admin/publicite/a-valider", adminOnly: true, badge: "/api/admin/ads/a-valider/compte" },
    "ad-campaigns",
    "ad-creatives",
    { label: "Ressources", slugs: ["ads-brand-kit", "ad-rushes", "ad-facts", "ad-competitors", "ad-instructions", "ad-learnings"] },
    { label: "Réglages", slugs: ["ad-accounts", "ads-settings"] },
  ],
  /**
   * Ce que TIM facture. Aucune collection : l'écran lit Pennylane à la demande.
   * Réservé aux admins, les partenaires n'en voient rien.
   */
  Facturation: [{ label: "Rapprochement", href: "/admin/facturation", adminOnly: true }],
  /**
   * Les chiffres : une page par sujet, des tableaux et des graphiques. Réservé
   * aux admins. Des vues calculées, et l'historique Axonaut en lecture.
   */
  Analyses: [
    { label: "Facturation", href: "/admin/analyses/facturation", adminOnly: true },
    { label: "Prévisionnel", href: "/admin/analyses/previsionnel", adminOnly: true },
    { label: "Clients & pipeline", href: "/admin/analyses/pipeline", adminOnly: true },
    { label: "Acquisition", href: "/admin/analyses/acquisition", adminOnly: true },
    { label: "SEO & GEO", href: "/admin/analyses/seo-geo", adminOnly: true },
    { label: "Vidéos", href: "/admin/analyses/videos", adminOnly: true },
    { label: "Support", href: "/admin/analyses/support", adminOnly: true },
    { label: "Développements", href: "/admin/analyses/developpements", adminOnly: true },
    { label: "Partenaires", href: "/admin/analyses/partenaires", adminOnly: true },
    // Ce que lisent les analyses et qui se règle ou se consulte à part : l'historique
    // Axonaut (avant Pennylane), et la catégorie parente de chaque catégorie Pennylane
    // (l'API ne la donne pas).
    { label: "Paramètres", slugs: ["axonaut-invoices", "expense-categories"] },
  ],
  /**
   * L'équipe d'agents IA, réservée à la direction : l'organigramme d'abord
   * (c'est là qu'on travaille), les fiches ensuite (noms, visages).
   */
  Agent: [
    // Le seul endroit où la direction coche ce qu'elle a fait (16/11/2026).
    { label: "Mes tâches", href: "/admin/mes-taches", directionOnly: true },
    { label: "Organigramme", href: "/admin/equipe-ia", directionOnly: true },
    { label: "Feuille de route", href: "/admin/feuille-de-route", directionOnly: true },
    { label: "Fiche produit", href: "/admin/globals/ai-team-brief", directionOnly: true },
    { label: "Fiches de l'équipe", slugs: ["ai-team-members"] },
  ],
  Utilisateurs: [
    { label: "Missions", slugs: ["missions", "mission-submissions"] },
    { label: "Récompenses", slugs: ["rewards", "reward-orders"] },
    { label: "Points", slugs: ["point-transactions"] },
  ],
  /**
   * Ce qui est en cours d'abord — c'est l'écran qu'on ouvre tous les jours —
   * puis « Paramètres », qui met à distance ce qui se règle une fois : les
   * colonnes du Kanban. Une seule entrée dedans pour l'instant, et c'est bien
   * ainsi : ce qui se règle ne doit pas côtoyer ce qui se travaille.
   */
  Développements: [
    "developments",
    "integrations",
    {
      label: "Paramètres",
      slugs: ["dev-statuses"],
      links: [{ label: "Modèles d'e-mail", href: "/admin/dev/modeles-email", adminOnly: true }],
    },
  ],
  /**
   * Les réglages : comptes, apparence, boîtes connectées — et les connexions
   * DU SUPPORT (Pennylane, Brevo, INSEE, Google) : état des variables, test,
   * notes. Aucune clé saisie là : elles vivent sur Vercel.
   */
  Système: [
    "users",
    "appearance",
    // L'identité de la société, puis le modèle du contrat qui la cite.
    // Réservés à TIM (invisibles aux autres rôles).
    "company-settings",
    "contract-settings",
    // Le programme type des formations (par profil).
    "training-settings",
    // Qui reçoit chaque e-mail interne (par rôle ; chacun peut le remplacer sur sa fiche).
    "team-emails",
    // Les types de rendez-vous (démo, prise de rendez-vous) : du paramétrage, réglé une fois (16/11/2026).
    "booking-types",
    "mailbox-connections",
    "media",
    { label: "Connexions du support", href: "/admin/connexions-support", adminOnly: true },
    // L'export des comptes du logiciel devient les utilisateurs de chaque fiche (02/12/2026) : un réglage qu'on lance de temps en temps.
    { label: "Import utilisateurs TIM", href: "/admin/import-utilisateurs", adminOnly: true },
  ],
};

export function isSubGroup(item: NavItem): item is NavSubGroup {
  return typeof item !== "string" && "slugs" in item;
}

export function isLink(item: NavItem): item is NavLink {
  return typeof item !== "string" && "href" in item;
}

/** Les adresses des liens libres du menu, pour départager deux liens imbriqués. */
const LINK_HREFS = Object.values(NAV_LAYOUT)
  .flat()
  .filter(isLink)
  .map((l) => l.href);

/**
 * Vrai si la page courante correspond à ce lien (règle de Payload : l'adresse,
 * ou une sous-page), SAUF si un lien plus précis du menu y correspond aussi :
 * sur « /admin/publicite/a-valider », « À valider » s'allume, pas « Tableau de
 * bord » (/admin/publicite) avec lui.
 */
export function isActiveHref(pathname: string, href: string, hrefs: readonly string[] = LINK_HREFS): boolean {
  const matches = (h: string) => pathname.startsWith(h) && ["/", undefined].includes(pathname[h.length]);
  return matches(href) && !hrefs.some((other) => other.length > href.length && other.startsWith(href) && matches(other));
}
