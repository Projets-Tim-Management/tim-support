import type { Access, CollectionBeforeChangeHook, CollectionBeforeDeleteHook, CollectionConfig, FieldAccess, Where } from "payload";

import { isAdmin } from "@/core/access";
import { AI_SHARE_MAX_PCT, DEFAULT_AI_SHARE_PCT, DEFAULT_META_FLOOR_EUR, validateAgentBudget } from "@/modules/ads/agent/limits";
import { PURGE_CONTEXT } from "@/modules/ads/lib/accounts";
import { LANDING_URL, OBJECTIVES } from "@/modules/ads/lib/campaign-options";
import { CTA_OPTIONS } from "@/modules/ads/lib/cta";
import { DEFAULT_TONE, TONES } from "@/modules/ads/lib/dimensions";
import { validatePlatform } from "@/modules/ads/lib/platforms";

/**
 * Campagnes (plan Publicité, §4.2 et §9 ter).
 *
 * Deux natures sur un seul enregistrement :
 *  - le MIROIR de la régie (état, budget, chiffres), écrit par la synchro
 *    seule. Ces champs sont verrouillés un par un : un budget modifiable ici
 *    sans être envoyé chez la régie ferait croire à une action qui n'a pas lieu ;
 *  - le BRIEF, qui est à nous : cible, douleur, offre, promesse, preuves,
 *    interdits, page d'arrivée, bouton, ton. Il se rédige AVANT que la campagne
 *    existe chez Meta — d'où la campagne `brouillon`, créée dans le support sans
 *    identifiant chez la régie (décision du 29/09/2026). En phase 3b, la
 *    publication posera l'identifiant sur ce même enregistrement : pas de
 *    doublon, et le brief reste attaché à ses chiffres.
 */


export const CAMPAIGN_STATUSES = [
  { label: "Brouillon", value: "brouillon" },
  { label: "Active", value: "active" },
  { label: "En pause", value: "en-pause" },
  { label: "Terminée", value: "terminee" },
] as const;

/** Champ du miroir : jamais écrit par l'API, seulement par la synchro (overrideAccess). */
const mirror = { create: () => false, update: () => false };

/** Modifiable à la création et tant que la campagne est un brouillon : ensuite, c'est la régie qui fait foi. */
const whileDraft: FieldAccess = ({ doc }) => !doc || doc.status === "brouillon";

/** Seul un brouillon se supprime : une campagne lue chez la régie porte des chiffres. */
const deleteDraftsOnly: Access = ({ req: { user } }) =>
  isAdmin({ req: { user } } as never) ? { status: { equals: "brouillon" } } : false;

/**
 * Une campagne créée dans le support est un brouillon, sans identifiant chez la
 * régie. La synchro, elle, crée toujours avec un identifiant : elle n'est pas
 * concernée.
 */
const draftOnCreate: CollectionBeforeChangeHook = ({ data, operation }) =>
  operation === "create" && !data?.externalId ? { ...data, status: "brouillon", platform: data?.platform || "meta" } : data;

/**
 * Supprimer une campagne — un brouillon à la main, ou toutes celles d'un compte
 * qu'on purge. Les relations requises vers une campagne sont « NOT NULL + ON
 * DELETE SET NULL » (le modèle de Payload) : sans ce ménage, Postgres refuse la
 * suppression (relecture du 29/09/2026, point E ; même piège que les comptes et
 * les fiches client). Une cascade écrite en SQL serait défaite par la prochaine
 * migration générée : c'est donc ici, dans la même transaction (`req`).
 *
 *  - l'historique de l'agent (décisions, étapes, agents, passages) part avec la
 *    campagne, enfants avant parents ; le registre des dépenses IA reste ;
 *  - les créas, NON : elles restent jusqu'à un refus explicite (décision du
 *    29/09/2026). Tant qu'il y en a, la suppression est refusée et dit pourquoi
 *    — sauf dans la purge d'un compte, qui emporte tout sciemment.
 */
const cleanUpBeforeDelete: CollectionBeforeDeleteHook = async ({ req, id }) => {
  const { payload } = req;
  const purge = Boolean(req.context?.[PURGE_CONTEXT]);
  if (!purge) {
    const { totalDocs } = await payload.count({ collection: "ad-creatives", where: { campaign: { equals: id } }, overrideAccess: true, req });
    if (totalDocs) {
      throw new Error(`Ce brouillon a ${totalDocs} créa${totalDocs > 1 ? "s" : ""} : refusez-les ou supprimez-les d'abord (onglet Créations). Elles ne partent pas sans décision de votre part.`);
    }
  }
  const runs = (await payload.find({ collection: "ad-agent-runs", where: { campaign: { equals: id } }, depth: 0, pagination: false, overrideAccess: true, req })).docs.map((r) => r.id);
  const steps: { collection: "ad-decisions" | "ad-agent-steps" | "ad-agents" | "ad-agent-runs" | "ad-creatives"; where: Where }[] = [
    { collection: "ad-decisions", where: { campaign: { equals: id } } },
    ...(runs.length
      ? ([
          { collection: "ad-agent-steps", where: { run: { in: runs } } },
          { collection: "ad-agents", where: { run: { in: runs } } },
          { collection: "ad-agent-runs", where: { id: { in: runs } } },
        ] as const)
      : []),
    ...(purge ? ([{ collection: "ad-creatives", where: { campaign: { equals: id } } }] as const) : []),
  ];
  for (const { collection, where } of steps) {
    const { errors } = await payload.delete({ collection, where, overrideAccess: true, req });
    if (errors?.length) throw new Error(`Suppression impossible : ${errors.length} ${collection} n'ont pas pu être supprimés (${errors[0]?.message ?? "raison inconnue"}).`);
  }
};

/**
 * Brief, agent, diffusion et parcours de lancement : le cycle de Meta, où le support CRÉE la campagne. Une campagne
 * Google Ads ou ChatGPT Ads est seulement LUE chez sa régie (17/12/2026) : sa fiche n'a que ses résultats.
 */
const metaOnly = (data: Partial<{ platform?: string | null }> | undefined) => !data?.platform || data.platform === "meta";

export const AdCampaigns: CollectionConfig = {
  slug: "ad-campaigns",
  labels: { singular: "Campagne", plural: "Campagnes" },
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "platform", "status", "kpis", "dailyBudget", "lastSyncAt"],
    group: "Publicité",
    components: { beforeListTable: ["/modules/ads/admin/PlatformTabs#CampaignPlatformTabs", "/modules/ads/admin/CampaignWizardLauncher#CampaignWizardLauncher"] },
    description:
      "Les campagnes : celles lues chez les régies (mises à jour chaque nuit, chiffres en lecture seule) et les brouillons préparés ici, avec leur brief.",
  },
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: deleteDraftsOnly },
  disableDuplicate: true,
  defaultSort: "-updatedAt",
  hooks: { beforeChange: [draftOnCreate], beforeDelete: [cleanUpBeforeDelete] },
  indexes: [{ fields: ["platform", "externalId"], unique: true }],
  fields: [
    { name: "name", type: "text", label: "Nom", required: true, access: { update: whileDraft } },
    // Le parcours jusqu'à la diffusion, l'étape en cours et le bouton qui y mène.
    { name: "launchTrack", type: "ui", admin: { condition: metaOnly, components: { Field: "/modules/ads/admin/LaunchTrack#LaunchTrack" } } },
    {
      type: "tabs",
      tabs: [
        {
          label: "Brief",
          admin: { condition: metaOnly },
          description: "Ce que la génération de créas lit. À nous, modifiable à tout moment.",
          fields: [
            // Le brief lu comme une annonce, en une phrase (17/12/2026).
            { name: "briefSummary", type: "ui", admin: { components: { Field: "/modules/ads/admin/BriefSummary#BriefSummary" } } },
            {
              name: "brief",
              type: "group",
              label: false,
              admin: { className: "ads-brief" },
              fields: [
                { name: "audience", type: "textarea", label: "Cible", admin: { placeholder: "Conducteurs de travaux et gérants de PME du BTP, 11 à 100 salariés, France" } },
                { name: "pain", type: "textarea", label: "Douleur", admin: { placeholder: "Dans les mots du client : « le pointage papier me coûte 2 h par semaine »" } },
                { name: "offer", type: "textarea", label: "Offre", admin: { placeholder: "Démo de 30 minutes, sans engagement", description: "Les chiffres écrits ici (durées, prix) sont autorisés dans les textes." } },
                { name: "promise", type: "textarea", label: "Promesse", admin: { description: "Ce qui change après — vérifiable." } },
                {
                  name: "proofs",
                  type: "relationship",
                  relationTo: "ad-facts",
                  hasMany: true,
                  label: "Preuves autorisées",
                  filterOptions: { active: { equals: true } },
                  admin: { description: "Les seuls chiffres que les textes pourront citer, avec l'offre." },
                },
                { name: "forbidden", type: "textarea", label: "Interdits de cette campagne", admin: { description: "Un par ligne. S'ajoutent à ceux du kit de marque." } },
                {
                  type: "row",
                  fields: [
                    {
                      name: "landingUrl",
                      type: "text",
                      label: "Page d'arrivée",
                      validate: (v: unknown) => (!v || LANDING_URL.test(String(v).trim()) ? true : "Une adresse complète en https://"),
                      admin: {
                        width: "60%",
                        placeholder: "https://tim-management.co/…",
                        description: "Les paramètres d'URL obligatoires sont ajoutés au téléchargement (plan, §4.8).",
                      },
                    },
                    { name: "cta", type: "select", label: "Bouton d'action", options: CTA_OPTIONS, defaultValue: "en-savoir-plus", admin: { width: "20%" } },
                    {
                      name: "tone",
                      type: "select",
                      label: "Ton",
                      options: [...TONES],
                      defaultValue: DEFAULT_TONE,
                      admin: { width: "20%", description: "Le tutoiement : en test étiqueté seulement." },
                    },
                  ],
                },
                {
                  name: "angles",
                  type: "array",
                  label: "Angles souhaités",
                  labels: { singular: "Angle", plural: "Angles" },
                  admin: { description: "Facultatif. Vide, trois angles sont proposés." },
                  fields: [{ name: "angle", type: "text", required: true }],
                },
              ],
            },
          ],
        },
        {
          label: "Agent",
          admin: { condition: metaOnly },
          description:
            "Le budget quotidien total, que l'agent partage entre l'IA et Meta (plan, §9 quater). Tant que la campagne n'est pas publiée, rien n'est dépensé chez Meta.",
          fields: [
            {
              name: "agentPanel",
              type: "ui",
              // Les agents se pilotent depuis Équipe IA (direction) : ici, un renvoi.
              admin: { components: { Field: "/modules/ads/admin/AgentTeamLink#AgentTeamLink" } },
            },
            {
              // D5 : ce que l'agent a le droit de faire seul sur la campagne en ligne (plan, §6).
              name: "autonomy",
              type: "select",
              label: "Autonomie de l'agent",
              defaultValue: "proposer",
              options: [
                { label: "Observer — il rapporte, il n'agit pas", value: "observer" },
                { label: "Proposer — tout passe par « À valider »", value: "proposer" },
                { label: "Autonome — il agit seul dans les garde-fous", value: "autonome" },
              ],
              admin: { className: "ads-autonomy", description: "Quel que soit le mode : une hausse de plus de 20 % ou la réactivation d'une campagne entière se valident à la main, et une pub refusée par Meta se met en pause d'office." },
            },
            // La répartition en une jauge (17/12/2026) : elle remplace les cases grisées de la décision de l'agent.
            { name: "budgetSplit", type: "ui", admin: { components: { Field: "/modules/ads/admin/BudgetSplit#BudgetSplit" } } },
            {
              name: "agentBudget",
              type: "group",
              label: false,
              admin: { className: "ads-budget" },
              validate: (value: unknown) => validateAgentBudget((value ?? {}) as Parameters<typeof validateAgentBudget>[0]),
              fields: [
                {
                  type: "row",
                  fields: [
                    { name: "totalDailyEur", type: "number", label: "Budget quotidien total (€)", min: 0, admin: { width: "34%", description: "IA et Meta ensemble." } },
                    {
                      name: "maxAiSharePct",
                      type: "number",
                      label: "Part IA maximale (%)",
                      min: 0,
                      max: AI_SHARE_MAX_PCT,
                      defaultValue: DEFAULT_AI_SHARE_PCT,
                      admin: { width: "33%", description: `De 0 à ${AI_SHARE_MAX_PCT} %. Sert une fois la campagne publiée.` },
                    },
                    {
                      name: "metaFloorEur",
                      type: "number",
                      label: "Plancher Meta (€/jour)",
                      min: 0,
                      defaultValue: DEFAULT_META_FLOOR_EUR,
                      admin: { width: "33%", description: "L'agent ne descend jamais la dépense Meta en dessous." },
                    },
                  ],
                },
                {
                  // La répartition en vigueur : copie de la dernière décision
                  // « répartition du budget », pour que les jauges ne relisent
                  // pas tout le journal. Écrite par l'agent seul.
                  name: "split",
                  type: "group",
                  label: "Répartition décidée par l'agent",
                  access: mirror,
                  // Lue dans la jauge ci-dessus (BudgetSplit) : plus de cases grisées.
                  admin: { readOnly: true, hidden: true },
                  fields: [
                    {
                      type: "row",
                      fields: [
                        { name: "aiDailyEur", type: "number", label: "IA (€/jour)", admin: { width: "25%" } },
                        { name: "metaDailyEur", type: "number", label: "Meta (€/jour)", admin: { width: "25%" } },
                        { name: "decidedAt", type: "date", label: "Décidée le", admin: { width: "25%", date: { pickerAppearance: "dayAndTime" } } },
                        { name: "decision", type: "relationship", relationTo: "ad-decisions", label: "Décision", admin: { width: "25%" } },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          // Publier chez Meta (plan Publicité, 3b) : un geste de Charlie, jamais d'un agent. Voir lib/publish.
          label: "Diffusion",
          admin: { condition: metaOnly },
          description: "Publier la campagne chez Meta selon le plan de diffusion de l'agent : tout naît en pause, la diffusion démarre à « Activer ».",
          fields: [
            { name: "publishPanel", type: "ui", admin: { components: { Field: "/modules/ads/admin/PublishPanel#PublishPanel" } } },
            {
              name: "publicationStatus",
              type: "select",
              label: "Publication",
              options: [
                { label: "En cours", value: "en-cours" },
                { label: "Publiée, en pause", value: "en-pause" },
                { label: "En diffusion", value: "active" },
                { label: "Échec", value: "echec" },
              ],
              index: true,
              access: mirror,
              admin: { hidden: true },
            },
            // L'état de la publication : identifiants obtenus chez Meta, journal. Écrit par le serveur seul.
            { name: "publication", type: "json", access: mirror, admin: { hidden: true } },
            { name: "publicationLeaseUntil", type: "date", access: mirror, admin: { hidden: true } },
          ],
        },
        {
          label: "Résultats",
          description: "Ce que la campagne a produit chez la régie, jour par jour — lu par la synchro, rien ne se modifie ici.",
          fields: [
            { name: "results", type: "ui", admin: { components: { Field: "/modules/ads/admin/CampaignResults#CampaignResults" } } },
            {
              type: "collapsible",
              label: "Chez la régie : compte, identifiants, état brut",
              admin: { initCollapsed: true },
              fields: [
                {
                  type: "row",
                  fields: [
                    {
                      name: "account",
                      type: "relationship",
                      relationTo: "ad-accounts",
                      label: "Compte",
                      index: true,
                      access: { update: whileDraft },
                      // Un brouillon se publie chez Meta : seul un compte Meta peut le porter. Une campagne lue chez
                      // Google / ChatGPT (créée par la synchro) garde un compte de sa propre régie.
                      filterOptions: ({ data }) => ({ platform: { equals: data?.platform && data.platform !== "meta" ? data.platform : "meta" } }),
                      admin: { width: "50%" },
                    },
                    { name: "externalId", type: "text", label: "Identifiant chez la régie", index: true, access: mirror, admin: { width: "50%", readOnly: true } },
                  ],
                },
                {
                  type: "row",
                  fields: [
                    { name: "status", type: "select", label: "État", options: [...CAMPAIGN_STATUSES], defaultValue: "brouillon", index: true, access: mirror, admin: { width: "33%", readOnly: true } },
                    { name: "objective", type: "select", label: "Objectif", options: [...OBJECTIVES], access: { update: whileDraft }, admin: { width: "33%" } },
                    {
                      name: "dailyBudget",
                      type: "number",
                      label: "Budget quotidien",
                      access: mirror,
                      admin: { width: "34%", readOnly: true, description: "En devise du compte, lu chez la régie." },
                    },
                  ],
                },
                { name: "externalStatus", type: "text", label: "État chez la régie (brut)", access: mirror, admin: { readOnly: true } },
                {
                  name: "lastSyncAt",
                  type: "date",
                  label: "Dernière synchro",
                  access: mirror,
                  admin: { readOnly: true, date: { pickerAppearance: "dayAndTime", displayFormat: "dd/MM/yyyy HH:mm" } },
                },
              ],
            },
          ],
        },
      ],
    },
    {
      // Copie de la régie du compte : une clé d'unicité ne traverse pas une relation.
      name: "platform",
      type: "text",
      label: "Régie",
      required: true,
      defaultValue: "meta",
      index: true,
      validate: validatePlatform,
      // Posée à la création (défaut « meta », ou par la synchro), jamais changée ensuite.
      access: { update: () => false },
      // Plus de colonne de droite pour elle seule (17/12/2026) : la fiche prend toute la largeur. Absente du
      // formulaire, mais colonne de la liste (« Régie »), à côté des onglets Meta / Google / ChatGPT.
      admin: { readOnly: true, condition: () => false, components: { Cell: "/modules/ads/admin/PlatformCell#PlatformCell" } },
    },
    // Derniers chiffres consolidés par la synchro : la colonne « 7 derniers jours »
    // de la liste. Absent du formulaire (un bloc de JSON n'y apprendrait rien).
    {
      name: "kpis",
      type: "json",
      label: "7 derniers jours",
      access: mirror,
      admin: { condition: () => false, components: { Cell: "/modules/ads/admin/CampaignKpisCell#CampaignKpisCell" } },
    },
  ],
};
