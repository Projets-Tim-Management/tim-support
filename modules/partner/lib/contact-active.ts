/**
 * Un contact qui se sert encore de TIM (02/12/2026). « Inactif dans TIM » le
 * garde sur la fiche mais le sort de l'espace client, des accès, des comptes de
 * licences et de la formation. Le « n'existe pas » couvre une ligne écrite sans
 * la valeur par défaut.
 */
export const ACTIVE_CONTACT = { or: [{ timInactive: { equals: false } }, { timInactive: { exists: false } }] };

/** Le filtre des contacts actifs d'une fiche. */
export const activeContactsOf = (clientId: number | string) => ({ and: [{ client: { equals: clientId } }, ACTIVE_CONTACT] });

/** Les contacts d'une fiche : les actifs, ou tous quand l'écran admin doit aussi montrer les inactifs. */
export const contactsOf = (clientId: number | string, opts: { withInactive?: boolean } = {}) =>
  opts.withInactive ? { client: { equals: clientId } } : activeContactsOf(clientId);

/** Les contacts actifs d'une fiche qui ont reçu leurs accès TIM : « vos accès sont prêts » ne compte qu'eux. */
export const readyAccessesOf = (clientId: number | string) => ({ and: [activeContactsOf(clientId), { timPassword: { exists: true } }] });

/** Le même filtre, en paramètres d'adresse de l'API REST (pour les écrans qui lisent `/payload-api/client-contacts`). */
export const activeContactsQuery = (clientId: number | string): string =>
  `where[and][0][client][equals]=${encodeURIComponent(String(clientId))}&where[and][1][or][0][timInactive][equals]=false&where[and][1][or][1][timInactive][exists]=false`;

/** La pastille « Actif » / « Inactif » d'un contact : la même dans la fiche et dans le dossier. */
export const timStatePill = (inactive: boolean) =>
  inactive
    ? { label: "Inactif", style: { background: "var(--tim-gray-bg)", color: "var(--tim-gray)" } }
    : { label: "Actif", style: { background: "var(--tim-green-bg)", color: "var(--tim-green)" } };
