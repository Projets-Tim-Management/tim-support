import type { AdminViewServerProps } from "payload";

import { DefaultTemplate } from "@payloadcms/next/templates";
import { Gutter } from "@payloadcms/ui";

import { hasAdminRole } from "@/core/access";

import TimUsersImportScreen from "./TimUsersImportScreen";

/**
 * « Import des utilisateurs TIM » (/admin/import-utilisateurs, menu Partenaires,
 * 02/12/2026) — voir lib/tim-users-import.ts. Réservé aux administrateurs.
 */
export default function TimUsersImportView({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req } = initPageResult;
  const { payload, user } = req;
  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={initPageResult.locale}
      params={params}
      payload={payload}
      permissions={initPageResult.permissions}
      searchParams={searchParams}
      user={user ?? undefined}
      visibleEntities={initPageResult.visibleEntities}
    >
      <Gutter>
        <header className="tui__head">
          <h1 className="tui__title">Import des utilisateurs TIM</h1>
          <p className="tui__sub">
            L&apos;export des comptes du logiciel devient les utilisateurs de chaque fiche, signée ou non. Vous rattachez chaque entreprise
            et chaque profil, vous voyez ce qui va changer, puis vous importez. Réimporter un fichier ne crée pas de doublon : chaque
            utilisateur est reconnu par son identifiant TIM, sinon par son e-mail.
          </p>
        </header>
        {hasAdminRole(user) ? <TimUsersImportScreen /> : <p className="tui__hint">Cet écran est réservé aux administrateurs.</p>}
      </Gutter>
    </DefaultTemplate>
  );
}
