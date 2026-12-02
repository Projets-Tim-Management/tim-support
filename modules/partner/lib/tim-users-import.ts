import { parseCsvLines } from "@/modules/marketing/lib/portal-csv";
import { PROFILS, type ProfilKey } from "@/modules/partner/lib/pricing";

/**
 * Import des utilisateurs du logiciel TIM (02/12/2026) : l'export des comptes
 * (id;email;first_name;last_name;Client;Profile;Etat) devient des contacts avec
 * profil de licence sur la fiche de chaque entreprise, qu'elle ait signé ou non :
 * une entreprise qui a testé a eu des utilisateurs.
 *
 * C'est Charlie qui décide : chaque entreprise du fichier est rattachée à une
 * fiche (ou ignorée), chaque profil du fichier à un profil du support (ou
 * ignoré). Les choix sont mémorisés pour le fichier suivant.
 *
 * Pas de doublon : un contact est reconnu par son identifiant TIM, sinon par son
 * e-mail sur la même fiche, sinon par son prénom et son nom sur la même fiche.
 * Réimporter le même fichier ne change rien.
 *
 * Un utilisateur « Inactif » entre aussi, marqué inactif : on garde la trace de
 * qui a testé, sans le montrer dans l'espace client, les accès, les comptes de
 * licences ni la formation.
 *
 * Pur : tout se décide ici et se teste sans base.
 */

export type ImportRow = {
  timId: number;
  email: string;
  firstName: string;
  lastName: string;
  company: string;
  profile: string;
  active: boolean;
};

/** Décision pour une entreprise : l'id de la fiche, ou « ignore ». */
export type CompanyChoice = string | "ignore";
/** Décision pour un profil : une clé du support, « none » (importé sans profil) ou « ignore ». */
export type ProfileChoice = ProfilKey | "none" | "ignore";

export type ExistingContact = {
  id: string;
  client: string;
  email: string | null;
  timUserId: number | null;
  firstName: string | null;
  lastName: string | null;
  licenceProfile: string | null;
  timInactive: boolean;
};

export type PlannedAction =
  | { kind: "create"; row: ImportRow; client: string; profile: ProfilKey | null }
  | { kind: "update"; row: ImportRow; contactId: string; client: string; changes: Record<string, unknown>; what: string[] }
  | { kind: "same"; row: ImportRow }
  | { kind: "skip"; row: ImportRow; reason: string };

const REQUIRED = ["id", "email", "first_name", "last_name", "client", "profile", "etat"];

/**
 * Les lignes du fichier, déjà décodé (voir decodeCsvBytes : un export Windows
 * garde ses accents). Séparateur « ; », « , » ou tabulation, guillemets et
 * retours à la ligne entre guillemets acceptés — le lecteur CSV du dossier client.
 * Lève une erreur lisible si une colonne manque.
 *
 * État : seuls « Actif » (ou vide) valent actif ; « Inactif », « Désactivé »…
 * et toute valeur inconnue valent inactif — on ne montre pas au client un compte
 * dont on ne sait pas s'il sert.
 */
export function parseTimUsersCsv(text: string): ImportRow[] {
  const lines = parseCsvLines(text).filter((l) => l.cells.some((c) => c.trim()));
  if (!lines.length) throw new Error("Le fichier est vide.");
  const head = lines[0].cells.map((h) => h.trim().toLowerCase());
  const missing = REQUIRED.filter((c) => !head.includes(c));
  if (missing.length) throw new Error(`Colonnes manquantes : ${missing.join(", ")}. Attendu : ${REQUIRED.join(";")}.`);
  const at = (cells: string[], name: string) => (cells[head.indexOf(name)] ?? "").trim();

  return lines.slice(1).flatMap(({ cells }) => {
    const timId = Number(at(cells, "id"));
    const company = at(cells, "client");
    if (!Number.isInteger(timId) || timId <= 0 || !company) return [];
    return [
      {
        timId,
        email: at(cells, "email").toLowerCase(),
        firstName: at(cells, "first_name"),
        lastName: at(cells, "last_name"),
        company,
        profile: at(cells, "profile"),
        active: !at(cells, "etat") || ["actif", "active"].includes(normalizeName(at(cells, "etat"))),
      },
    ];
  });
}

/** Un nom comparable : sans accents, casse, ponctuation ni forme juridique. */
export const normalizeName = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(sarl|sas|sasu|eurl|sa|sci)\b/g, " ")
    .replace(/[^a-z0-9]/g, "");

/** Les messageries grand public : leur domaine ne dit rien de l'entreprise. */
const GENERIC = /^(gmail|googlemail|hotmail|outlook|live|yahoo|orange|wanadoo|icloud|me|free|sfr|neuf|laposte|gmx|yopmail|proton|protonmail|aol|msn|azet|gamail|tim-management)\./;
export const companyDomain = (email: string): string | null => {
  const d = email.split("@")[1]?.toLowerCase().trim();
  return d && !GENERIC.test(d) ? d : null;
};

/** Le domaine d'entreprise le plus fréquent parmi ces adresses (messageries grand public écartées). Pur (testé). */
export function topDomain(emails: string[]): string | null {
  const counts = new Map<string, number>();
  let best: string | null = null;
  for (const email of emails) {
    const d = companyDomain(email);
    if (!d) continue;
    const n = (counts.get(d) ?? 0) + 1;
    counts.set(d, n);
    if (best === null || n > counts.get(best)!) best = d;
  }
  return best;
}

/** Un compte de l'équipe TIM glissé dans une entreprise (support+…@tim-management.co…). */
export const isTimAccount = (email: string): boolean => /@tim-management\.co$/i.test(email) || /^support[+_-]/i.test(email);

/**
 * Le profil du support dont le LIBELLÉ est exactement celui du fichier
 * (« Compagnon », « Conducteur de travaux »…). Rien d'autre n'est deviné :
 * « Chef de chantier restreint » se choisit à la main.
 */
export function exactProfile(label: string): ProfilKey | null {
  const n = normalizeName(label);
  if (n === "administrateur") return "admin";
  return PROFILS.find((p) => normalizeName(p.label) === n)?.key ?? null;
}

/** Ce que l'import fera de chaque ligne. Pur (testé). */
export function planImport(
  rows: ImportRow[],
  companies: Record<string, CompanyChoice | undefined>,
  profiles: Record<string, ProfileChoice | undefined>,
  existing: ExistingContact[],
  opts: { skipTimAccounts: boolean },
): PlannedAction[] {
  const byTimId = new Map(existing.filter((c) => c.timUserId != null).map((c) => [c.timUserId!, c]));
  const byEmail = new Map(existing.filter((c) => c.email).map((c) => [`${c.client}|${c.email!.toLowerCase()}`, c]));
  // En dernier recours, le prénom et le nom sur la même fiche (dans un sens ou l'autre : « Seité Denis » = « Denis
  // Seité »), parmi les contacts saisis avant tout import : une personne déclarée au dossier avec une autre adresse
  // que son compte TIM (03/12/2026, 9 doublons au premier import). Un nom porté par deux contacts ne décide rien.
  const nameKey = (client: string, a?: string | null, b?: string | null) => `${client}|${normalizeName(a ?? "")}|${normalizeName(b ?? "")}`;
  const byName = new Map<string, ExistingContact | null>();
  for (const c of existing.filter((x) => x.timUserId == null && (x.firstName || x.lastName))) {
    for (const k of new Set([nameKey(c.client, c.firstName, c.lastName), nameKey(c.client, c.lastName, c.firstName)])) {
      byName.set(k, byName.has(k) && byName.get(k)?.id !== c.id ? null : c);
    }
  }
  const seen = new Set<number>();
  // Un contact ne sert qu'à UNE ligne : deux comptes TIM ne se posent jamais sur la même personne.
  const claimed = new Set<string>();
  const fileIds = new Set(rows.map((r) => r.timId));

  return rows.map((row): PlannedAction => {
    if (seen.has(row.timId)) return { kind: "skip", row, reason: "Ligne en double dans le fichier" };
    seen.add(row.timId);
    if (opts.skipTimAccounts && isTimAccount(row.email)) return { kind: "skip", row, reason: "Compte de l'équipe TIM" };
    const company = companies[row.company];
    if (!company) return { kind: "skip", row, reason: "Entreprise non rattachée" };
    if (company === "ignore") return { kind: "skip", row, reason: "Entreprise ignorée" };
    const choice = profiles[row.profile];
    if (!choice) return { kind: "skip", row, reason: "Profil non choisi" };
    if (choice === "ignore") return { kind: "skip", row, reason: "Profil ignoré" };
    const profile = choice === "none" ? null : choice;

    const byMail = row.email ? byEmail.get(`${company}|${row.email}`) : undefined;
    const byPerson = !byTimId.has(row.timId) && !byMail && (row.firstName || row.lastName) ? (byName.get(nameKey(company, row.firstName, row.lastName)) ?? undefined) : undefined;
    // Reconnu par l'adresse ou le nom : pas s'il est déjà pris par une autre ligne, ni s'il porte un AUTRE compte du fichier.
    const guess = byMail ?? byPerson;
    if (!byTimId.has(row.timId) && guess && (claimed.has(guess.id) || (guess.timUserId != null && guess.timUserId !== row.timId && fileIds.has(guess.timUserId)))) {
      return { kind: "skip", row, reason: byMail ? "Même adresse qu'un autre compte du fichier" : "Homonyme à trancher" };
    }
    const found = byTimId.get(row.timId) ?? guess;
    if (!found) return { kind: "create", row, client: company, profile };
    if (found.client !== company) return { kind: "skip", row, reason: "Déjà sur une autre fiche" };
    claimed.add(found.id);

    const changes: Record<string, unknown> = {};
    const what: string[] = [];
    if (found.timUserId !== row.timId) changes.timUserId = row.timId;
    if (profile && found.licenceProfile !== profile) {
      changes.licenceProfile = profile;
      what.push("profil");
    }
    if (found.timInactive !== !row.active) {
      changes.timInactive = !row.active;
      what.push(row.active ? "réactivé" : "désactivé");
    }
    if (!found.firstName?.trim() && row.firstName) changes.firstName = row.firstName;
    if (!found.lastName?.trim() && row.lastName) changes.lastName = row.lastName;
    // L'adresse du compte TIM fait foi : reconnu par son nom, le contact la prend.
    if (row.email && (!found.email || (byPerson && found.email !== row.email))) {
      changes.email = row.email;
      if (found.email) what.push("e-mail");
    }
    if (!Object.keys(changes).length) return { kind: "same", row };
    // Rattacher l'identifiant TIM ou compléter un nom n'est pas un changement qu'on montre.
    return { kind: "update", row, contactId: found.id, client: company, changes, what: what.length ? what : ["complété"] };
  });
}
