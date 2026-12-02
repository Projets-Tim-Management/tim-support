import type { GlobalConfig } from "payload";

import { isAdmin } from "@/core/access";

/**
 * La mémoire de l'import des utilisateurs TIM (02/12/2026) : les choix faits au
 * dernier import — quelle fiche pour chaque entreprise du fichier, quel profil
 * du support pour chaque profil TIM — pour ne pas les refaire au suivant.
 * Écrit par l'écran d'import, jamais saisi à la main.
 */
export const TimUsersImport: GlobalConfig = {
  slug: "tim-users-import",
  label: "Import des utilisateurs TIM",
  admin: { hidden: true },
  access: { read: isAdmin, update: isAdmin },
  fields: [
    { name: "companyMap", type: "json" },
    { name: "profileMap", type: "json" },
    { name: "lastImportAt", type: "date" },
    { name: "lastSummary", type: "text" },
  ],
};
