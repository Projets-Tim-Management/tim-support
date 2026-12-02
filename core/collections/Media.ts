import { APIError, type CollectionBeforeDeleteHook, type CollectionConfig } from "payload";

import { isAdmin, isBackoffice } from "@/core/access";
import { mediaRead } from "@/core/lib/media-access";

/**
 * Médias (uploads) : logos partenaires, visuels de récompenses, captures de
 * missions, visuels de features. `upload: true` active le stockage de fichiers.
 *
 * Stockage sur Vercel Blob en prod (plugin vercelBlobStorage) ; disque local
 * en dev. Les fichiers sont servis par le CDN ; la LISTE, elle, est réservée
 * au back-office (voir mediaRead). Écriture réservée aux admins.
 */
/**
 * Une image des e-mails ne se supprime pas tant qu'un design OU une campagne
 * envoyée s'en sert (03/12/2026) : un e-mail envoyé va chercher ses images à
 * chaque ouverture, et le design suivant les réutilise. Toute image est
 * vérifiée, étiquetée ou non (une adresse collée dans un design compte aussi).
 * Le refus nomme ce qui s'en sert ; une vérification impossible refuse aussi.
 */
const keepEmailImages: CollectionBeforeDeleteHook = async ({ req, id }) => {
  const media = (await req.payload.findByID({ collection: "media", id, depth: 0, overrideAccess: true, req }).catch(() => null)) as { url?: string | null } | null;
  if (!media?.url) return;
  const url = media.url;
  let designs: { name?: string; design?: unknown }[];
  let campaigns: { subject?: string; message?: unknown }[];
  try {
    [designs, campaigns] = await Promise.all([
      req.payload.find({ collection: "email-designs", limit: 0, pagination: false, depth: 0, overrideAccess: true, req, select: { name: true, design: true } }).then((r) => r.docs as never),
      req.payload.find({ collection: "mass-email-campaigns", limit: 0, pagination: false, depth: 0, overrideAccess: true, req, select: { subject: true, message: true } }).then((r) => r.docs as never),
    ]);
  } catch {
    throw new APIError("Impossible de vérifier si cette image sert dans un e-mail : réessayez.", 503);
  }
  const uses = (v: unknown) => JSON.stringify(v ?? "").includes(url);
  const using = [
    ...designs.filter((d) => uses(d.design)).map((d) => `le design « ${d.name} »`),
    ...campaigns.filter((c) => uses(c.message)).map((c) => `la campagne « ${c.subject} »`),
  ];
  if (using.length) {
    const shown = using.slice(0, 3).join(", ") + (using.length > 3 ? ` et ${using.length - 3} autre(s)` : "");
    throw new APIError(`Cette image sert dans ${shown} : un e-mail envoyé la charge à chaque ouverture. Retirez-la d'abord du design.`, 409);
  }
};

export const Media: CollectionConfig = {
  slug: "media",
  labels: { singular: "Média", plural: "Médias" },
  admin: { group: "Système", defaultColumns: ["filename", "emailUsage", "alt", "createdAt"] },
  // Lecture par l'API : back-office seulement, le partenaire limité à ses
  // pièces (mediaRead) ; upload possible par tout compte back-office (avatars,
  // pièces jointes) ; modification/suppression = admins.
  access: {
    read: mediaRead,
    create: isBackoffice,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    beforeDelete: [keepEmailImages],
    // Qui a déposé le fichier : un partenaire relit ce qu'il vient de déposer
    // avant même d'avoir enregistré la fiche (voir mediaRead).
    beforeChange: [
      ({ data, operation, req }) =>
        operation === "create" && req.user?.id != null ? { ...data, createdBy: req.user.id } : data,
    ],
  },
  fields: [
    {
      name: "alt",
      type: "text",
      label: "Texte alternatif",
    },
    {
      /**
       * D'où vient l'image (03/12/2026) : les images déposées depuis l'éditeur
       * d'e-mails portent l'étiquette « E-mail », et les logos du style de
       * marque « E-mail · Style ». On ne les range pas avec celles du site : un
       * e-mail déjà envoyé en a besoin à chaque ouverture.
       */
      name: "emailUsage",
      type: "select",
      label: "Utilisation",
      options: [
        { label: "E-mail", value: "email" },
        { label: "E-mail · Style", value: "style" },
      ],
      index: true,
      admin: {
        position: "sidebar",
        description: "Posée par l'éditeur d'e-mails. Une image utilisée dans un design ou une campagne envoyée ne peut pas être supprimée.",
      },
    },
    {
      name: "createdBy",
      type: "relationship",
      relationTo: "users",
      label: "Déposé par",
      access: { update: () => false },
      admin: { readOnly: true, position: "sidebar" },
    },
  ],
  /**
   * Fichiers stockés TELS QUELS : ni recadrage, ni point focal, ni tailles
   * dérivées. Les visuels sont servis en taille d'origine.
   *
   * Ce n'est pas qu'une préférence, c'est une contrainte : les GIF de
   * démonstration dépassent les 200 images, et les faire retravailler par la
   * bibliothèque d'images échouait — au-delà de sa limite de pixels, puis au-delà
   * du délai d'une fonction. La garantie ne tient d'ailleurs pas à ces trois
   * options, mais à l'absence de `sharp` dans la configuration Payload, qui est
   * ce qui empêche RÉELLEMENT le ré-encodage (voir payload.config.ts).
   */
  upload: { focalPoint: false, crop: false },
};
