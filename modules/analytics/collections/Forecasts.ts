import type { CollectionConfig } from "payload";

import { isAdmin } from "@/core/access";

/**
 * Les prévisionnels enregistrés (14/12/2026) : un scénario par ligne
 * (« Prévisionnel 1 », « Avec un commercial en mars »…), édité depuis
 * Analyses › Prévisionnel. Le point de départ (clients, essais, coûts moyens)
 * n'est pas stocké : il se relit à chaque ouverture, à partir des données
 * réelles. On ne garde que les réglages et les hypothèses (voir
 * modules/analytics/lib/forecast.ts).
 *
 * `summary` : les chiffres du scénario au moment où il a été enregistré. Celui
 * marqué « référence » est lu par les agents.
 */
export const Forecasts: CollectionConfig = {
  slug: "forecasts",
  labels: { singular: "Prévisionnel", plural: "Prévisionnels" },
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "reference", "updatedAt"],
    group: "Analyses",
    hidden: true,
  },
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  defaultSort: "createdAt",
  hooks: {
    // Un seul scénario de référence : en marquer un retire la marque des autres.
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        if (doc.reference && !previousDoc?.reference) {
          await req.payload.update({
            collection: "forecasts",
            where: { and: [{ reference: { equals: true } }, { id: { not_equals: doc.id } }] },
            data: { reference: false },
            overrideAccess: true,
            req,
          });
        }
        return doc;
      },
    ],
  },
  fields: [
    { name: "name", type: "text", required: true, label: "Nom" },
    { name: "notes", type: "textarea", label: "Notes" },
    { name: "horizon", type: "number", defaultValue: 12, label: "Horizon (mois)" },
    { name: "trialProbability", type: "number", defaultValue: 50, label: "Probabilité qu'un essai signe (%)" },
    { name: "openingCash", type: "number", label: "Trésorerie de départ (€)" },
    { name: "cashAlert", type: "number", label: "Seuil d'alerte de trésorerie (€)" },
    { name: "reference", type: "checkbox", defaultValue: false, label: "Prévisionnel de référence (lu par les agents)", index: true },
    { name: "lines", type: "json", label: "Hypothèses" },
    { name: "prospects", type: "json", label: "Essais réglés à la main" },
    { name: "summary", type: "json", label: "Chiffres au dernier enregistrement" },
  ],
};
