/**
 * Relances « Scène » (16/12/2026) : passe la séquence « marketing » au style
 * Scène, dans l'ordre validé par la direction, avec les deux nouveautés :
 *
 *   1 Planning · 2 Pointage · 3 Stock · 4 Messagerie · 5 Feuille d'heures
 *   6 Suivi de chantier · 7 Engins · 8 Documents · 9 Rentabilité
 *
 * ⚠️ La base est PARTAGÉE avec la production : à lancer seulement au moment de
 * la mise en production du code qui sait rendre le style « scene » — sinon la
 * production enverrait les nouveaux messages avec l'ancien habillage.
 *
 *   npx tsx scripts/relances-scenes.ts            → montre ce qui changerait
 *   npx tsx scripts/relances-scenes.ts --apply    → écrit (copie de l'avant sur le Bureau)
 *
 * Les prospects déjà en cours gardent la liste de messages programmée à leur
 * inscription : l'ordre et les deux nouveautés valent pour les suivants.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

type Content = {
  key: string;
  scene: string;
  title: string;
  subject?: string;
  paragraphs: string[];
  payoff: string;
  cta?: string;
  url?: string;
};

/** Les textes des maquettes validées ; titre, objet, bouton et lien existants gardés sauf pour les nouveautés. */
export const RELANCES_SCENES: Content[] = [
  {
    key: "planning-ouvrier",
    scene: "planning",
    title: "Quand le planning saute à 6h40",
    paragraphs: ["Avant, c'était le tableur à refaire, puis la matinée au téléphone. Avec Tim, vous glissez Paulo sur Lilas. Il est prévenu sur son téléphone. Il est 6h41."],
    payoff: "L'idée n'est pas d'avoir un outil de plus, c'est d'avoir moins de matinées à rattraper.",
  },
  {
    key: "pointage",
    scene: "pointage",
    title: "Les heures qu'on retrouve le vendredi",
    paragraphs: [
      "Personne ne triche. C'est simplement qu'entre le chantier et le bureau, il se perd toujours quelque chose.",
      "Chacun pointe depuis son téléphone, sur le chantier. Les heures, absences et intempéries arrivent au bureau dans la journée.",
    ],
    payoff: "Ce n'est pas du contrôle en plus. C'est de la ressaisie en moins.",
  },
  {
    key: "stock",
    scene: "stock",
    title: "Le rouleau de gaine qu'on rachète encore",
    subject: "Le rouleau de gaine qu'on rachète encore",
    paragraphs: [
      "Il en restait trois au dépôt. Personne ne le savait, alors on est repassé au négoce. Le matériel n'est pas perdu : il est juste quelque part où personne ne regarde.",
      "Matériel et consommables, du dépôt au chantier, avec leur coût.",
    ],
    payoff: "On n'achète plus ce qu'on a déjà.",
    cta: "Voir le stock",
    url: "https://tim-management.co/gestion-stock",
  },
  {
    key: "messagerie",
    scene: "messagerie",
    title: "La photo qu'on cherche dans 300 messages",
    subject: "La photo qu'on cherche dans 300 messages",
    paragraphs: [
      "Les échanges du chantier vivent dans des groupes perso, avec les numéros de chacun. Le jour où il faut la photo du réseau ou le plan modifié, on remonte le fil pendant dix minutes.",
    ],
    payoff: "Les échanges du chantier au même endroit, sans numéro personnel.",
    cta: "Voir la messagerie",
    url: "https://tim-management.co/messagerie",
  },
  {
    key: "feuilles-heures",
    scene: "feuilles-heures",
    title: "Deux jours par mois sur un tableur",
    paragraphs: [
      "Recopier les heures, vérifier ligne à ligne, recommencer quand le total ne tombe pas juste : la paie glisse de deux jours chaque mois.",
      "La feuille d'heures se remplit pendant que les équipes pointent. Le 28, elle est déjà là, et l'export pour la paie tient en un clic.",
    ],
    payoff: "Le temps gagné ne se voit pas sur le chantier. Il se voit le 30.",
  },
  {
    key: "suivi-chantier",
    scene: "suivi-chantier",
    title: "On s'en aperçoit à la facture",
    paragraphs: ["Le chantier était prévu en douze jours. Il en a pris seize. Vous le découvrez en facturant : les heures sont passées, la marge aussi."],
    payoff: "Avec Tim, l'écart se voit pendant que le chantier tourne encore.",
  },
  {
    key: "planning-engins",
    scene: "engins",
    title: "La mini-pelle que personne ne trouve",
    paragraphs: ["Deux chantiers la réclament le même jour. Vous en louez une, et vous apprenez le lendemain que la vôtre était libre."],
    payoff: "Le matériel qu'on retrouve coûte moins cher que celui qu'on loue.",
  },
  {
    key: "documents-rh",
    scene: "documents",
    title: "Le contrat qu'on cherche un mardi matin",
    paragraphs: [
      "Une visite médicale qu'on croyait à jour, un contrat rangé quelque part. Le classement n'est pas le problème : c'est de ne pas retrouver, au mauvais moment.",
      "Avec Tim, contrats, absences et congés sont sur la fiche de la bonne personne, et vous êtes prévenu avant qu'une échéance tombe.",
    ],
    payoff: "Ce n'est pas le rangement qui coûte cher. C'est la recherche.",
  },
  {
    key: "analytique",
    scene: "rentabilite",
    title: "Vos chantiers rentables, ce sont lesquels ?",
    paragraphs: [
      "Vous savez que certains rapportent et d'autres non. Mais lesquels, et pourquoi ? Sans les heures réelles, la réponse reste une impression.",
      "Tim rapproche ce qui était prévu de ce qui a été consommé, chantier par chantier. Le prochain devis se fait avec les vraies heures, pas avec les mêmes marges que l'an dernier.",
    ],
    payoff: "On ne pilote pas ce qu'on ne mesure pas.",
  },
];

type Msg = Record<string, unknown> & { key?: string; id?: string };

/** La nouvelle liste de messages, à partir de l'actuelle (pure, testée). */
export function nextMessages(current: Msg[]): Msg[] {
  return RELANCES_SCENES.map((c) => {
    const old = current.find((m) => m.key === c.key);
    // L'identifiant de ligne n'est pas recopié : Payload en donne un neuf à chaque ligne réécrite.
    const base: Msg = { ...(old ?? { delayValue: 2, delayUnit: "mois", besoin: null, image: null }) };
    delete base.id;
    return {
      ...base,
      key: c.key,
      style: "scene",
      scene: c.scene,
      title: c.title,
      subject: c.subject ?? (old?.subject as string | undefined) ?? c.title,
      paragraphs: c.paragraphs.map((text) => ({ text })),
      payoff: c.payoff,
      cta: c.cta ?? old?.cta,
      url: c.url ?? old?.url,
      image: old?.image && typeof old.image === "object" ? (old.image as { id?: unknown }).id : (old?.image ?? null),
    };
  });
}

async function main() {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    process.env[m[1]] ??= v;
  }
  const apply = process.argv.includes("--apply");
  const { getPayload } = await import("payload");
  const { default: config } = await import("@payload-config");
  const payload = await getPayload({ config });
  const seq = (await payload.find({ collection: "sequences", where: { key: { equals: "marketing" } }, limit: 1, depth: 0, overrideAccess: true })).docs[0] as
    | { id: number; messages?: Msg[] }
    | undefined;
  if (!seq) throw new Error("Séquence « marketing » introuvable");
  const current = seq.messages ?? [];
  const next = nextMessages(current);
  console.log("Avant :", current.map((m) => m.key).join(" → "));
  console.log("Après :", next.map((m) => `${m.key} (${m.scene})`).join(" → "));
  const dropped = current.filter((m) => !next.some((n) => n.key === m.key)).map((m) => m.key);
  if (dropped.length) throw new Error(`Messages qui disparaîtraient : ${dropped.join(", ")} — arrêt.`);
  if (!apply) {
    console.log("\nRien n'est écrit. Relancer avec --apply pour enregistrer.");
    process.exit(0);
  }
  const backup = join(homedir(), "Desktop", `sauvegarde-sequence-marketing-${new Date().toISOString().slice(0, 10)}.json`);
  writeFileSync(backup, JSON.stringify(current, null, 2));
  await payload.update({ collection: "sequences", id: seq.id, data: { messages: next } as never, overrideAccess: true });
  console.log(`\nEnregistré. Copie de l'ancienne version : ${backup}`);
  process.exit(0);
}

if (process.argv[1]?.endsWith("relances-scenes.ts")) void main();
