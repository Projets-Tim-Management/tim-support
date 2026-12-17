import type { CollectionConfig } from "payload";

import { isAdmin } from "@/core/access";

/**
 * Ce qui a été renvoyé à ChatGPT Ads, demande par demande (17/12/2026 — voir modules/ads/lib/openai-conversions.ts) :
 * une ligne par soumission (un seul événement, `lead_created`). C'est elle qui empêche de renvoyer deux fois la même
 * demande, et qui garde la raison d'un écart. Écrite par le serveur seul.
 *
 * À part des conversions Meta (ad-conversions) : son index unique (soumission, étape) y bloquerait l'envoi Meta.
 */
export const OpenAiAdsConversions: CollectionConfig = {
  slug: "openai-ads-conversions",
  labels: { singular: "Conversion renvoyée à ChatGPT Ads", plural: "Conversions renvoyées à ChatGPT Ads" },
  admin: {
    useAsTitle: "eventId",
    defaultColumns: ["sentAt", "submission", "status", "withOppref"],
    group: "Publicité",
    hidden: true,
  },
  access: { read: isAdmin, create: () => false, update: () => false, delete: () => false },
  defaultSort: "-sentAt",
  fields: [
    { name: "submission", type: "relationship", relationTo: "form-submissions", required: true, unique: true, index: true },
    { name: "eventId", type: "text", label: "Identifiant envoyé (celui du pixel)" },
    { name: "eventAt", type: "date", label: "Date de la demande", admin: { date: { pickerAppearance: "dayAndTime" } } },
    { name: "withOppref", type: "checkbox", label: "Avec la référence de clic ChatGPT" },
    {
      name: "status",
      type: "select",
      required: true,
      options: [
        { label: "Envoyé", value: "envoye" },
        { label: "Non envoyé", value: "ignore" },
      ],
    },
    { name: "detail", type: "text", label: "Raison ou réponse de ChatGPT Ads" },
    { name: "sentAt", type: "date", required: true, index: true, admin: { date: { pickerAppearance: "dayAndTime" } } },
  ],
};
