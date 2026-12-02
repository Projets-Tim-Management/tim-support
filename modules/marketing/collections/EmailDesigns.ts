import type { CollectionConfig } from "payload";

import { isAdmin } from "@/core/access";
import { normalizeDesign } from "@/modules/marketing/lib/email-design/types";

/**
 * Les designs d'e-mail sur mesure (03/12/2026) : l'éditeur par blocs de l'e-mail
 * de masse les crée et les modifie (/admin/emails-de-masse/design), l'écran
 * d'envoi les propose comme modèles. Le contenu est un JSON de blocs (voir
 * lib/email-design/types.ts), rendu par lib/email-design/render.ts.
 *
 * Hors menu (NAV_HIDDEN) : on y accède depuis l'écran E-mail de masse.
 */
export const EmailDesigns: CollectionConfig = {
  slug: "email-designs",
  labels: { singular: "Design d'e-mail", plural: "Designs d'e-mail" },
  admin: { useAsTitle: "name", defaultColumns: ["name", "subject", "updatedAt"], group: "Marketing" },
  defaultSort: "-updatedAt",
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  fields: [
    { name: "name", type: "text", label: "Nom", required: true },
    { name: "subject", type: "text", label: "Objet" },
    { name: "preheader", type: "text", label: "Texte d'aperçu" },
    {
      name: "design",
      type: "json",
      label: "Blocs",
      required: true,
      // Conformé à l'écriture, d'où qu'elle vienne (éditeur, API, agent) : la base ne garde jamais
      // une couleur, une adresse ou un bloc que le rendu refuserait (relu de même à chaque lecture).
      hooks: { beforeValidate: [({ value }) => (value === undefined ? value : normalizeDesign(value))] },
    },
  ],
};
