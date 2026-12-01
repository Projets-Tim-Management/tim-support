/**
 * « Choisissez votre lundi » : le prospect choisit lui-même le lundi où démarre
 * sa phase de test (01/12/2026). Avant, l'e-mail annonçait un seul lundi en
 * toutes lettres et il fallait répondre pour en convenir.
 *
 * Le modèle d'e-mail reçoit la variable {{choix_lundi}} : quelques lundis, un
 * lien chacun. Le lien mène à /demarrage/<jeton>, où le lundi cliqué arrive
 * présélectionné, à confirmer. Rien ne s'enregistre à l'ouverture : certains
 * filtres de messagerie visitent les liens avant le destinataire.
 *
 * Pur : partagé par le composeur, l'API et la page publique.
 */

/** Combien de lundis on propose, à partir du premier démarrable. */
export const MONDAYS_OFFERED = 4;

/** Marque, dans l'historique, de la tâche créée par le choix du client. */
export const TEST_START_STEP = "choix-lundi";

/** Les `count` lundis à partir de `first` (AAAA-MM-JJ, un lundi). */
export function mondaysFrom(first: string, count = MONDAYS_OFFERED): string[] {
  const d = new Date(`${first}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return [];
  return Array.from({ length: count }, (_, i) => {
    const m = new Date(d);
    m.setUTCDate(d.getUTCDate() + 7 * i);
    return m.toISOString().slice(0, 10);
  });
}

/** « lundi 14 décembre » — en UTC, comme le calcul des lundis. */
export const mondayLabel = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  });

/** La variable {{choix_lundi}} : un lundi par ligne, chacun un lien vers la page de choix. */
export const mondayChoicesMarkdown = (pageUrl: string, mondays: string[]): string =>
  mondays.map((m) => `- [${mondayLabel(m)}](${pageUrl}?date=${m})`).join("\n");
