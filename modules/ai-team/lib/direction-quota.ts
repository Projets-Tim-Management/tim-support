import type { Payload } from "payload";

import { localMidnight } from "@/modules/ads/lib/zoned";
import { PARIS_TZ } from "@/core/lib/dates";
import { DAY_MS, parisDay } from "@/modules/ai-team/lib/format";
import { teamOfKey, type TeamKey } from "@/modules/ai-team/lib/veille-domains";

/**
 * LE PLAFOND DE « MES TÂCHES » (décision du 12/12/2026 : « maximum 5 tâches par semaine… on va dire 6, comme ça ça
 * leur fait 2 tâches chacun. Bien réfléchies par les chefs de secteur, que des choses utiles pour avancer et atteindre
 * les objectifs. Le reste, ils sont assez en autonomie. Toute la partie commerciale, je la fais de base. »).
 *
 *  - 2 tâches par chef et par semaine (lundi → dimanche, heure de Paris) : Mark (publicité), Sergey (SEO & GEO),
 *    Jordan (commercial). Ce qu'un sous-agent dépose compte pour son bureau. Une tâche donnée compte, même retirée
 *    ensuite : un chef ne remplit pas la place qu'elle libère.
 *  - HORS PLAFOND (choix de la direction) : l'alerte « 🔴 Urgent — Répondre à… » (un prospect du site attend), les
 *    alertes du code (budget…), les demandes pour le site vitrine, la lettre des nouveautés, les règles des articles,
 *    et Publicité › À valider (qui n'est pas dans cette collection).
 *  - Le commercial au cas par cas (appeler tel client, relancer tel essai, facture en retard) ne va plus dans « Mes
 *    tâches » : il devient une tâche sur la fiche du CRM (lib/crm-handoff), là où la direction fait déjà le commercial.
 *
 * Tenu par le code à chaque dépôt (revue de Mark, objectifs de Sergey, point de Jordan, conversation, moteur
 * publicitaire), pas seulement par la consigne des agents.
 */

export const WEEKLY_TASKS_PER_CHIEF = 2;

/** Les titres qui ne comptent pas : ils sont posés par le code ou relèvent d'un circuit à part. */
const EXEMPT_PREFIXES = ["🔴 Urgent", "Site vitrine : ", "Lettre des nouveautés", "Règles des articles : "];

/** Une demande hors plafond (alerte, urgence, vitrine, lettre, règles des articles). Pure (testée). */
export const isExemptRequest = (r: { title?: unknown; origin?: unknown }): boolean => r.origin === "alerte" || EXEMPT_PREFIXES.some((p) => String(r.title ?? "").startsWith(p));

/** Le lundi 0 h (heure de Paris) de la semaine de `now`. Pure (testée). */
export function weekStart(now: Date): Date {
  const today = parisDay(now);
  const d = new Date(`${today}T12:00:00Z`);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY_MS);
  return localMidnight(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate(), PARIS_TZ);
}

type Raw = Record<string, unknown>;

/** Les tâches déjà données cette semaine par chaque bureau (demandes comptées et objectifs de Sergey). */
export async function usedThisWeek(payload: Payload, now: Date): Promise<Record<TeamKey, number>> {
  const since = weekStart(now).toISOString();
  const [requests, objectives] = await Promise.all([
    payload.find({ collection: "ai-team-requests", where: { createdAt: { greater_than_equal: since } }, pagination: false, depth: 1, overrideAccess: true, select: { member: true, title: true, origin: true } as never }),
    payload.find({ collection: "ai-team-objectives", where: { createdAt: { greater_than_equal: since } }, pagination: false, depth: 1, overrideAccess: true, select: { member: true } as never }),
  ]);
  const used: Record<TeamKey, number> = { sea: 0, seo: 0, com: 0 };
  const office = (m: unknown) => (m && typeof m === "object" && (m as Raw).key ? teamOfKey(String((m as Raw).key)) : null);
  for (const r of requests.docs as unknown as Raw[]) {
    const o = office(r.member);
    if (o && !isExemptRequest(r)) used[o] += 1;
  }
  for (const r of objectives.docs as unknown as Raw[]) {
    const o = office(r.member);
    if (o) used[o] += 1;
  }
  return used;
}

/** Les places qui restent à un bureau cette semaine (0 au moins). Une lecture impossible ne bloque pas : 0 place, par prudence. */
export async function slotsLeft(payload: Payload, office: TeamKey, now: Date): Promise<number> {
  const used = await usedThisWeek(payload, now).catch(() => null);
  return used ? Math.max(0, WEEKLY_TASKS_PER_CHIEF - used[office]) : 0;
}

/** La phrase rendue à l'agent quand son bureau a déjà donné ses tâches de la semaine. */
export const quotaFullReason = (office: TeamKey) =>
  `Ton bureau a déjà donné ses ${WEEKLY_TASKS_PER_CHIEF} tâches de la semaine à la direction (plafond fixé par la direction le 12/12/2026). Garde l'idée dans ton carnet pour la revue de la semaine prochaine, ou fais-la toi-même si tu le peux.${office === "com" ? " Une action sur un client ou un prospect précis va sur sa fiche du CRM, pas dans « Mes tâches »." : ""}`;

/** La règle jointe à la consigne de chaque chef qui donne des tâches à la direction. */
export const DIRECTION_TASK_RULES = [
  `- LA DIRECTION N'A QUE ${WEEKLY_TASKS_PER_CHIEF} TÂCHES PAR SEMAINE POUR TON BUREAU (décision du 12/12/2026 : « 2 tâches chacun, bien réfléchies, que des choses utiles pour avancer et atteindre les objectifs ; le reste, vous êtes en autonomie »). Le code refuse les suivantes.`,
  "- Choisis les 2 qui font le plus avancer un objectif de la feuille de route, cette semaine. Ce que ton équipe peut faire ou décider seule, elle le fait : ne le remonte pas.",
  "- Chaque tâche est TRÈS PRÉCISE : un titre qui commence par un verbe, la page ou l'écran exact (lien), des étapes numérotées que la direction suit sans réfléchir (quoi cliquer, quoi écrire — le texte complet quand il y a à écrire), le temps estimé, l'objectif qu'elle sert, et ce qu'on mesurera. Pas de « réfléchir à », « regarder », « envisager ».",
  "- Une question ne se pose que si la réponse débloque une décision : fermée (oui / non, ou un choix), avec ta recommandation.",
  "- Le commercial au cas par cas (appeler tel client, relancer tel prospect, une facture) n'est pas une tâche pour « Mes tâches » : la direction le fait déjà, depuis le CRM.",
].join("\n");
