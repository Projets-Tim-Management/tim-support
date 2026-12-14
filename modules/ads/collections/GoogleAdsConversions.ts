import type { CollectionConfig } from "payload";

import { isAdmin } from "@/core/access";

/**
 * Ce qui a été renvoyé à Google Ads, lead par lead (14/12/2026 — voir
 * modules/ads/lib/google-conversions.ts) : une ligne par soumission et par étape
 * (lead qualifié, client signé). C'est elle qui empêche de renvoyer deux fois la
 * même étape, et qui garde ce que Google a répondu. Écrite par le serveur seul.
 *
 * À part des conversions Meta (ad-conversions) : là-bas, une soumission n'a
 * qu'une ligne par étape, toutes régies confondues.
 */
export const GoogleAdsConversions: CollectionConfig = {
  slug: "google-ads-conversions",
  labels: { singular: "Conversion renvoyée à Google", plural: "Conversions renvoyées à Google" },
  admin: {
    useAsTitle: "transactionId",
    defaultColumns: ["sentAt", "step", "submission", "status"],
    group: "Publicité",
    hidden: true,
  },
  access: { read: isAdmin, create: () => false, update: () => false, delete: () => false },
  defaultSort: "-sentAt",
  indexes: [{ fields: ["submission", "step"], unique: true }],
  fields: [
    { name: "submission", type: "relationship", relationTo: "form-submissions", required: true, index: true },
    {
      name: "step",
      type: "select",
      required: true,
      index: true,
      options: [
        { label: "Lead qualifié (démo programmée)", value: "qualified" },
        { label: "Client signé", value: "won" },
      ],
    },
    { name: "transactionId", type: "text", required: true },
    { name: "conversionActionId", type: "text" },
    { name: "eventAt", type: "date", label: "Date de la conversion", admin: { date: { pickerAppearance: "dayAndTime" } } },
    { name: "value", type: "number", label: "Valeur envoyée (€)" },
    { name: "consent", type: "checkbox", label: "Accord « Publicité » du visiteur" },
    {
      name: "status",
      type: "select",
      required: true,
      options: [
        { label: "Envoyé", value: "envoye" },
        { label: "Non envoyé", value: "ignore" },
      ],
    },
    { name: "detail", type: "text", label: "Raison ou réponse de Google" },
    { name: "sentAt", type: "date", required: true, index: true, admin: { date: { pickerAppearance: "dayAndTime" } } },
  ],
};
