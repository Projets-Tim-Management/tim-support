import type { CollectionConfig, PayloadRequest } from "payload";

import {
  ALL_ROLES,
  ROLES,
  hasBackofficeRole,
  hideUnlessSuperAdmin,
  isAdminOrSelf,
  isPartnerMetier,
  isSuperAdminAccess,
  isSuperAdminOrSelf,
  superAdminOnlyField,
} from "@/core/access";
import { guardSuperAdminOnChange, guardSuperAdminOnDelete } from "@/core/hooks/superAdmin";
import { TEAM_EMAIL_OPTIONS, TEAM_ROLES } from "@/core/lib/team-emails";
import { buildResetPasswordEmail } from "@/core/lib/reset-password-email";

/** Libellés FR des rôles pour le champ select. */
const ROLE_LABELS: Record<(typeof ALL_ROLES)[number], string> = {
  [ROLES.superAdmin]: "Super-admin",
  [ROLES.admin]: "Admin",
  [ROLES.partnerMetier]: "Partenaire — Métier",
  [ROLES.partnerUtilisateur]: "Partenaire — Utilisateur",
  [ROLES.support]: "Support",
};

/**
 * Utilisateurs du back-office.
 *
 * SÉCURITÉ — pas d'auto-inscription :
 *  - `access.create` = admins uniquement → personne ne peut créer un compte
 *    sans être un admin connecté. C'est TOI qui crées les accès.
 *  - `access.admin`  = admins uniquement → seuls les admins entrent dans /admin
 *    (élargi aux rôles partenaire/support en Phase 5).
 *  - Le champ `roles` n'est modifiable que par un admin (anti-escalade), et le
 *    rôle super-admin est protégé par des gardes dédiés (voir core/hooks/superAdmin).
 *
 * Exception unique : tant que la base ne contient AUCUN utilisateur, Payload
 * autorise la création du tout premier compte via /admin (« Create first
 * user »). Ensuite, verrouillé.
 */
export const Users: CollectionConfig = {
  slug: "users",
  labels: { singular: "Utilisateur", plural: "Utilisateurs" },
  admin: {
    useAsTitle: "email",
    defaultColumns: ["lastName", "firstName", "email", "roles"],
    group: "Système",
    // Dans le menu du super-admin seulement : un admin n'a rien à y faire.
    hidden: hideUnlessSuperAdmin,
  },
  auth: {
    /**
     * 30 jours (demandé le 05/11/2026 : se reconnecter chaque matin était
     * pénible). Avant : 24 heures, et à l'origine les 2 heures par défaut de Payload.
     *
     * Le jeton n'est renouvelé qu'au CHANGEMENT DE PAGE dans le back-office, et
     * seulement dans les quatre dernières minutes avant son terme. Une fiche
     * laissée ouverte pendant une réunion, un long e-mail en cours de rédaction,
     * et l'enregistrement renvoyait vers l'écran de connexion — travail perdu.
     *
     * Un mois de travail tient désormais dans une session. Le compromis est
     * assumé : un poste laissé déverrouillé reste connecté plus longtemps, ce
     * qui pour un back-office interne pèse moins que la perte de saisie et les
     * reconnexions quotidiennes. « Se déconnecter » reste le geste sur un poste partagé.
     */
    tokenExpiration: 30 * 24 * 60 * 60,
    /** Charte ÉQUIPE au lieu du message brut de Payload (16/12/2026). */
    forgotPassword: {
      generateEmailSubject: () => buildResetPasswordEmail({ token: "" }).subject,
      generateEmailHTML: (args) => {
        const user = args?.user as { firstName?: string | null; email?: string | null } | undefined;
        return buildResetPasswordEmail({
          token: args?.token ?? "",
          firstName: user?.firstName,
          email: user?.email,
          audience: isPartnerMetier(user) ? "partenaire" : "tim",
        }).html;
      },
    },
  },
  access: {
    // `admin` (droit d'entrer dans /admin) doit renvoyer un booléen strict.
    // Élargi à TOUS les rôles back-office : partenaires et support se connectent
    // au même /admin mais voient une interface restreinte (nav filtrée par
    // admin.hidden, dashboard gardé, access control row-level Phase 3).
    admin: ({ req: { user } }) => hasBackofficeRole(user),
    // Les comptes se gèrent au super-admin seul (direction@) : un admin lit
    // les comptes (les noms des collègues s'affichent partout), modifie le
    // sien, mais n'en crée, n'en supprime ni n'en re-rôle aucun autre.
    create: isSuperAdminAccess,
    read: isAdminOrSelf,
    update: isSuperAdminOrSelf,
    delete: isSuperAdminAccess,
  },
  hooks: {
    // Protection du rôle super-admin (attribution, dernier super-admin, suppression).
    beforeChange: [guardSuperAdminOnChange],
    beforeDelete: [guardSuperAdminOnDelete],
  },
  fields: [
    {
      // Bouton « Enregistrer le mot de passe » inline, en tête de formulaire
      // (juste sous la section e-mail / mot de passe). Actif dès qu'un champ est
      // modifié. Voir admin/components/SaveButton.tsx.
      name: "passwordSave",
      type: "ui",
      admin: { components: { Field: "/admin/components/SaveButton#default" } },
    },
    {
      name: "avatar",
      type: "upload",
      relationTo: "media",
      label: "Photo de profil",
      admin: {
        position: "sidebar",
        description: "Affichée comme avatar du compte.",
        // Upload direct (Finder) sans le drawer Payload.
        components: { Field: "/admin/fields/DirectUpload#default" },
      },
    },
    { name: "firstName", type: "text", label: "Prénom" },
    { name: "lastName", type: "text", label: "Nom" },
    {
      // Nom complet, calculé automatiquement depuis prénom + nom, caché du
      // formulaire. Conservé pour les affichages qui l'utilisent (avatar, barre
      // du haut, colonnes de liste, useAsTitle éventuel).
      name: "name",
      type: "text",
      admin: { hidden: true },
      hooks: {
        beforeChange: [
          ({ siblingData }) =>
            [siblingData?.firstName, siblingData?.lastName].filter(Boolean).join(" ") || undefined,
        ],
      },
    },
    {
      name: "roles",
      type: "select",
      label: "Rôles",
      hasMany: true,
      defaultValue: [ROLES.admin],
      options: ALL_ROLES.map((value) => ({ label: ROLE_LABELS[value], value })),
      // Posé par le super-admin seul (anti-escalade : un admin ne se donne pas
      // de rôle, ni à personne). L'attribution du rôle super-admin est en plus
      // gardée par guardSuperAdminOnChange.
      access: {
        create: superAdminOnlyField,
        update: superAdminOnlyField,
      },
    },
    {
      // Les e-mails d'équipe que reçoit ce compte (core/lib/team-emails.ts) :
      // ceux de ses rôles (Système → « E-mails de l'équipe »), ou sa propre liste.
      // Chacun règle le sien depuis « Mon compte » ; le super-admin, tous.
      type: "collapsible",
      label: "E-mails reçus",
      admin: {
        initCollapsed: true,
        description: "Les e-mails internes de l'équipe (rapprochement, parcours client, publicité, agendas). Les e-mails aux clients ne passent pas par ici.",
        // Seulement pour les comptes internes à TIM : un partenaire utilisateur ne reçoit pas d'e-mail d'équipe.
        condition: (data) => ((data?.roles as string[] | undefined) ?? []).some((r) => (TEAM_ROLES as string[]).includes(r)),
      },
      fields: [
        {
          name: "teamEmailsMode",
          type: "radio",
          label: "Ce que reçoit ce compte",
          defaultValue: "role",
          options: [
            { label: "Les e-mails de ses rôles (réglage Système → E-mails de l'équipe)", value: "role" },
            { label: "Une liste personnelle", value: "custom" },
          ],
        },
        {
          name: "teamEmails",
          type: "select",
          hasMany: true,
          label: "E-mails reçus",
          options: TEAM_EMAIL_OPTIONS,
          admin: {
            description: "Cochez ce que ce compte doit recevoir. Une alerte critique que personne ne reçoit part quand même au super-admin.",
            condition: (_data, siblingData) => siblingData?.teamEmailsMode === "custom",
          },
        },
      ],
    },
    {
      // LIEN User ↔ Partenaire — la « clé de scoping » (voir docs/RBAC-PLAN.md §2).
      // Un compte de rôle partenaire ne voit que les données de CETTE fiche.
      name: "partner",
      type: "relationship",
      relationTo: "partners",
      label: "Fiche partenaire",
      index: true,
      admin: {
        position: "sidebar",
        description: "Fiche partenaire rattachée à ce compte (rôles partenaire uniquement).",
        // Affiché seulement quand un rôle partenaire est sélectionné.
        condition: (data, siblingData) => {
          const roles = ((siblingData?.roles ?? data?.roles) as string[] | undefined) ?? [];
          return roles.includes(ROLES.partnerMetier) || roles.includes(ROLES.partnerUtilisateur);
        },
      },
      // Seul un admin peut définir/modifier le rattachement (anti-usurpation :
      // un partenaire ne doit jamais pouvoir se relier à une autre fiche).
      access: {
        create: superAdminOnlyField,
        update: superAdminOnlyField,
      },
      // Cohérence : requis pour un rôle partenaire, et le type de la fiche
      // (partnerKind) doit correspondre au rôle (métier ↔ utilisateur).
      validate: async (
        value: unknown,
        { req, siblingData }: { req: PayloadRequest; siblingData?: unknown },
      ) => {
        const roles = (Array.isArray((siblingData as { roles?: unknown })?.roles)
          ? (siblingData as { roles: string[] }).roles
          : []) as string[];
        const isMetier = roles.includes(ROLES.partnerMetier);
        const isUtil = roles.includes(ROLES.partnerUtilisateur);
        if (!isMetier && !isUtil) return true;
        if (!value) return "Sélectionne la fiche partenaire associée à ce compte.";
        try {
          const partner = await req.payload.findByID({
            collection: "partners",
            id: value as string | number,
            depth: 0,
            overrideAccess: true,
            req,
          });
          const kind = (partner as { partnerKind?: string })?.partnerKind;
          if (isMetier && kind !== "metier")
            return "Cette fiche partenaire n'est pas de type « Métier ».";
          if (isUtil && kind !== "utilisateur")
            return "Cette fiche partenaire n'est pas de type « Utilisateur ».";
        } catch {
          return "Fiche partenaire introuvable.";
        }
        return true;
      },
    },
  ],
};
