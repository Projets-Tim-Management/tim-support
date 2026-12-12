/**
 * Les REPÈRES DATÉS du site vitrine : les jours où le site a changé, joints à
 * la mission de chaque agent avec la fiche produit (loadBriefBlock).
 *
 * Pourquoi dans le code et pas dans une consigne : une consigne vise un bureau,
 * se retire, et se lit comme une préférence. Un repère est un fait : tous les
 * agents qui lisent un chiffre doivent savoir qu'avant et après ne se comparent
 * pas de la même façon (décision du 12/12/2026, après la mise en ligne du
 * nouveau site les 11 et 12/12).
 *
 * Ajouter un repère : une ligne ici, datée, avec ce qu'elle change pour la
 * lecture des chiffres.
 */

export type SiteMilestone = { date: string; title: string; reading: string[] };

export const SITE_MILESTONES: SiteMilestone[] = [
  {
    date: "2026-12-11",
    title: "Nouveau site vitrine tim-management.co en ligne (refonte complète : pages, textes, formulaires, landing pages)",
    reading: [
      "C'est LE repère pour lire l'évolution : compare l'avant et l'après de cette date (leads reçus dans le CRM et leurs pages d'arrivée, demandes qualifiées, clics et positions Search Console et Bing, présence dans les IA). Dis-le quand un chiffre bouge à partir de là, en hausse comme en baisse.",
      "Patience : pas de verdict sur la conversion avant 4 semaines pleines après la mise en ligne, ni sur le SEO avant 8 à 12 semaines (Google réexplore et reclasse). Avant, parle de premiers signaux, pas de résultats.",
      "Toute remarque sur une page part de la page ACTUELLE du site, pas de ce que tu sais de l'ancienne.",
    ],
  },
  {
    date: "2026-12-11",
    title: "Bannière cookies (CookieYes) : aucune balise Google avant l'accord « Analytique »",
    reading: [
      "GA4 ne compte plus que les visiteurs qui acceptent : visites, vues de page et événements BAISSENT mécaniquement à partir du 11/12/2026 sans que l'activité baisse. Ne compare JAMAIS une période GA4 d'avant (ou à cheval sur) le 11/12/2026 avec une période d'après, et ne lis pas cette baisse comme un recul du site.",
      "Pour la même raison, un taux « leads ÷ visites GA4 » est gonflé après cette date. La référence reste le nombre de demandes reçues dans le CRM ; Search Console et Bing ne sont pas touchés.",
      "L'ancienne estimation « GA4 sous-compte d'environ 40 % » ne vaut plus après cette date : la part comptée est inconnue.",
      "Les conversions qualify_lead et close_convert_lead ne remontent à GA4 que pour les demandes dont le visiteur a accepté les cookies. Le pixel et l'API Conversions de Meta ne changent pas.",
    ],
  },
  {
    date: "2026-12-11",
    title: "Landing B (/lp/demande-demo-suivi-temps-v2) : formulaire déplacé dans la 3e section",
    reading: [
      "Ses demandes arrivent en emplacement « lp-section » au lieu de « lp-hero » (variante toujours « v2 ») : c'est un NOUVEAU test A/B. Ne compare pas A et B d'avant le 11/12/2026 avec ceux d'après, et ne lis pas la bascule de « lp-hero » vers « lp-section » comme un changement de comportement des visiteurs.",
    ],
  },
  {
    date: "2026-12-11",
    title: "Bouton flottant du site : « Écrire au support » devient « Écrire à l'équipe » (contact@tim-management.co)",
    reading: ["Ces e-mails sont traités par l'équipe hors du support : ils n'arrivent plus dans les tickets. Téléphone et prise de rendez-vous inchangés."],
  },
];

const DAY_MS = 86_400_000;
const frDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

/** Le paragraphe joint à la mission de chaque agent, avec le recul en jours au moment de la lecture. Pure (testée). */
export function siteMilestonesBlock(now: Date, milestones: SiteMilestone[] = SITE_MILESTONES): string {
  const past = milestones.filter((m) => new Date(`${m.date}T00:00:00+01:00`).getTime() <= now.getTime());
  if (!past.length) return "";
  const byDate = new Map<string, SiteMilestone[]>();
  for (const m of past) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
  const sections = [...byDate].map(([date, ms]) => {
    const days = Math.floor((now.getTime() - new Date(`${date}T00:00:00+01:00`).getTime()) / DAY_MS);
    const ago = days === 0 ? "aujourd'hui" : days === 1 ? "il y a 1 jour" : `il y a ${days} jours`;
    return `### ${frDate(date)} (${ago})\n${ms.map((m) => `- ${m.title}\n${m.reading.map((r) => `  · ${r}`).join("\n")}`).join("\n")}`;
  });
  return `\n\nLES REPÈRES DATÉS DU SITE VITRINE (des faits, à prendre en compte dans TOUTE lecture de chiffres et dans tes verdicts ; quand ton analyse couvre une de ces dates, dis-le explicitement) :\n${sections.join("\n")}`;
}
