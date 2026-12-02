import { describe, expect, it } from "vitest";

import { companyDomain, exactProfile, isTimAccount, parseTimUsersCsv, planImport, type ExistingContact } from "@/modules/partner/lib/tim-users-import";

const CSV = `﻿id;email;first_name;last_name;Client;Profile;Etat
703;clatour@aralia.eu;Christelle;LATOUR;Aralia;Administrateur;Actif
709;NGerard@aralia.eu;Nicolas;GERARD;Aralia;Chef de chantier restreint;Actif
712;br@icloud.com;Brandon;BOUSSARD;Aralia;Compagnon;Inactif
488;support+ctsm@tim-management.co;Support;Tim Management;CTSM;Administrateur;Actif
93;t@test.fr;Test;test;TEST;Compagnon;Actif
`;

const contact = (o: Partial<ExistingContact>): ExistingContact => ({
  id: "1", client: "32", email: null, timUserId: null, firstName: null, lastName: null, licenceProfile: null, timInactive: false, ...o,
});

describe("import des utilisateurs TIM", () => {
  it("lit le fichier : e-mail en minuscules, état, lignes sans id écartées", () => {
    const rows = parseTimUsersCsv(CSV + "x;y;z;w;Aralia;Compagnon;Actif\n");
    expect(rows).toHaveLength(5);
    expect(rows[1]).toEqual({ timId: 709, email: "ngerard@aralia.eu", firstName: "Nicolas", lastName: "GERARD", company: "Aralia", profile: "Chef de chantier restreint", active: true });
    expect(rows[2].active).toBe(false);
  });

  it("refuse un fichier sans les bonnes colonnes", () => {
    expect(() => parseTimUsersCsv("nom;prenom\nA;B")).toThrow(/Colonnes manquantes/);
  });

  it("ne devine que les profils identiques, jamais « restreint »", () => {
    expect(exactProfile("Compagnon")).toBe("compagnon");
    expect(exactProfile("Administrateur")).toBe("admin");
    expect(exactProfile("Conducteur de travaux")).toBe("conducteur");
    expect(exactProfile("Chef de chantier restreint")).toBeNull();
  });

  it("repère les comptes TIM et ignore les messageries grand public", () => {
    expect(isTimAccount("support+ctsm@tim-management.co")).toBe(true);
    expect(isTimAccount("clatour@aralia.eu")).toBe(false);
    expect(companyDomain("clatour@aralia.eu")).toBe("aralia.eu");
    expect(companyDomain("br@icloud.com")).toBeNull();
  });

  it("crée, met à jour, laisse ce qui est à jour et écarte ce qui n'est pas choisi", () => {
    const rows = parseTimUsersCsv(CSV);
    const existing = [
      contact({ id: "a", email: "clatour@aralia.eu", licenceProfile: "admin" }), // reconnu par l'e-mail : on y pose l'identifiant TIM
      contact({ id: "b", timUserId: 709, licenceProfile: "chefChantier", timInactive: false, email: "ngerard@aralia.eu", firstName: "Nicolas", lastName: "GERARD" }),
    ];
    const plan = planImport(
      rows,
      { Aralia: "32", CTSM: "15" },
      { Administrateur: "admin", "Chef de chantier restreint": "chefChantier", Compagnon: "compagnon" },
      existing,
      { skipTimAccounts: true },
    );
    expect(plan.map((a) => a.kind)).toEqual(["update", "same", "create", "skip", "skip"]);
    expect(plan[0]).toMatchObject({ changes: { timUserId: 703 }, what: ["complété"] });
    expect(plan[2]).toMatchObject({ client: "32", profile: "compagnon" });
    expect(plan[3]).toMatchObject({ reason: "Compte de l'équipe TIM" });
    expect(plan[4]).toMatchObject({ reason: "Entreprise non rattachée" });
  });

  it("passe un utilisateur inactif quand le fichier le dit, et ne le déplace jamais de fiche", () => {
    const [row] = parseTimUsersCsv(CSV.replace("Chef de chantier restreint;Actif", "Chef de chantier restreint;Inactif")).filter((r) => r.timId === 709);
    const plan = planImport([row], { Aralia: "32" }, { "Chef de chantier restreint": "chefChantier" }, [contact({ id: "b", timUserId: 709, licenceProfile: "chefChantier" })], { skipTimAccounts: true });
    expect(plan[0]).toMatchObject({ kind: "update", changes: { timInactive: true }, what: ["désactivé"] });
    const moved = planImport([row], { Aralia: "99" }, { "Chef de chantier restreint": "chefChantier" }, [contact({ id: "b", timUserId: 709 })], { skipTimAccounts: true });
    expect(moved[0]).toMatchObject({ kind: "skip", reason: "Déjà sur une autre fiche" });
  });

  it("réimporter le même fichier ne crée rien", () => {
    const rows = parseTimUsersCsv(CSV).filter((r) => r.company === "Aralia");
    const choices = { companies: { Aralia: "32" }, profiles: { Administrateur: "admin", "Chef de chantier restreint": "chefChantier", Compagnon: "compagnon" } } as const;
    const first = planImport(rows, choices.companies, choices.profiles, [], { skipTimAccounts: true });
    const created = first.flatMap((a, i) =>
      a.kind === "create" ? [contact({ id: String(i), client: a.client, email: a.row.email, timUserId: a.row.timId, firstName: a.row.firstName, lastName: a.row.lastName, licenceProfile: a.profile, timInactive: !a.row.active })] : [],
    );
    expect(created).toHaveLength(3);
    expect(planImport(rows, choices.companies, choices.profiles, created, { skipTimAccounts: true }).every((a) => a.kind === "same")).toBe(true);
  });
});

describe("reconnaître une personne par son nom (03/12/2026)", () => {
  const row = { timId: 693, email: "annec.lecorre@gmail.com", firstName: "Anne Claude", lastName: "Le Corre", company: "Seité", profile: "Compagnon", active: false };
  const old = (o: Partial<ExistingContact>): ExistingContact => ({ id: "230", client: "172", email: "denis.seite+lecorre@outlook.fr", timUserId: null, firstName: "Anne Claude", lastName: "Le Corre", licenceProfile: "compagnon", timInactive: false, ...o });

  it("rattache le contact déclaré avec une autre adresse, sans le recréer", () => {
    const [a] = planImport([row], { Seité: "172" }, { Compagnon: "compagnon" }, [old({})], { skipTimAccounts: true });
    expect(a).toMatchObject({ kind: "update", contactId: "230", changes: { timUserId: 693, timInactive: true, email: "annec.lecorre@gmail.com" } });
  });

  it("accepte le prénom et le nom inversés, sans accents ni casse", () => {
    const [a] = planImport([{ ...row, firstName: "LE CORRE", lastName: "anne-claude" }], { Seité: "172" }, { Compagnon: "compagnon" }, [old({})], { skipTimAccounts: true });
    expect(a.kind).toBe("update");
  });

  it("ne décide rien si deux contacts portent ce nom, ni si le contact a déjà un identifiant TIM", () => {
    expect(planImport([row], { Seité: "172" }, { Compagnon: "compagnon" }, [old({}), old({ id: "999", email: "x@y.fr" })], { skipTimAccounts: true })[0].kind).toBe("create");
    expect(planImport([row], { Seité: "172" }, { Compagnon: "compagnon" }, [old({ timUserId: 5 })], { skipTimAccounts: true })[0].kind).toBe("create");
  });
});

describe("revue du 03/12/2026 : domaine dominant et filtre des contacts actifs", async () => {
  const { topDomain } = await import("@/modules/partner/lib/tim-users-import");
  const { activeContactsOf, activeContactsQuery } = await import("@/modules/partner/lib/contact-active");

  it("trouve le domaine d'entreprise le plus fréquent, en ignorant les messageries grand public", () => {
    expect(topDomain(["a@gmail.com", "b@gmail.com", "c@etbh.fr", "d@etbh.fr", "e@autre.fr"])).toBe("etbh.fr");
    expect(topDomain(["a@gmail.com", "b@hotmail.fr"])).toBeNull();
    expect(topDomain([])).toBeNull();
  });

  it("le filtre serveur et le filtre d'adresse disent la même chose", () => {
    expect(activeContactsOf(12)).toEqual({ and: [{ client: { equals: 12 } }, { or: [{ timInactive: { equals: false } }, { timInactive: { exists: false } }] }] });
    const q = new URLSearchParams(activeContactsQuery(12));
    expect(q.get("where[and][0][client][equals]")).toBe("12");
    expect(q.get("where[and][1][or][0][timInactive][equals]")).toBe("false");
    expect(q.get("where[and][1][or][1][timInactive][exists]")).toBe("false");
    expect(activeContactsQuery("1&x=2")).toContain("1%26x%3D2");
  });
});

describe("import des utilisateurs TIM : jamais deux comptes sur une personne (02/12/2026)", () => {
  const row = (timId: number, email: string, firstName = "Jean", lastName = "Martin", active = true) => ({ timId, email, firstName, lastName, company: "Aralia", profile: "Compagnon", active });
  const plan = (rows: ReturnType<typeof row>[], existing: ExistingContact[]) =>
    planImport(rows, { Aralia: "32" }, { Compagnon: "compagnon" }, existing, { skipTimAccounts: true });

  it("un contact reconnu par son nom ne sert qu'à une ligne : le second compte est à trancher", () => {
    const jean = contact({ id: "C", email: "jean@perso.fr", firstName: "Jean", lastName: "Martin" });
    const p = plan([row(10, "jm.old@x.fr", "Jean", "Martin", false), row(20, "jm@x.fr")], [jean]);
    expect(p[0]).toMatchObject({ kind: "update", contactId: "C" });
    expect(p[1]).toMatchObject({ kind: "skip", reason: "Homonyme à trancher" });
  });

  it("deux comptes de la même adresse : le premier prend le contact, le second n'écrase rien", () => {
    const c = contact({ id: "N", email: "chef@aralia.eu" });
    const p = plan([row(1, "chef@aralia.eu"), row(2, "chef@aralia.eu")], [c]);
    expect(p.map((a) => a.kind)).toEqual(["update", "skip"]);
    expect(p[1]).toMatchObject({ reason: "Même adresse qu'un autre compte du fichier" });
  });

  it("un contact qui porte un autre compte du fichier n'est pas repris par l'adresse", () => {
    const c = contact({ id: "N", email: "chef@aralia.eu", timUserId: 1 });
    const p = plan([row(2, "chef@aralia.eu"), row(1, "chef@aralia.eu")], [c]);
    expect(p[0]).toMatchObject({ kind: "skip" });
    expect(p[1]).toMatchObject({ kind: "update", contactId: "N" });
  });

  it("état : seul « Actif » (ou vide) vaut actif, toute autre valeur vaut inactif", () => {
    const csv = (etat: string) => `id;email;first_name;last_name;Client;Profile;Etat\n1;a@b.fr;A;B;Aralia;Compagnon;${etat}\n`;
    expect(parseTimUsersCsv(csv("Actif"))[0].active).toBe(true);
    expect(parseTimUsersCsv(csv(""))[0].active).toBe(true);
    for (const etat of ["Inactif", "inactive", "Désactivé", "???"]) expect(parseTimUsersCsv(csv(etat))[0].active).toBe(false);
  });

  it("lit un export Windows (Windows-1252) sans casser les accents", async () => {
    const { decodeCsvBytes } = await import("@/modules/marketing/lib/portal-csv");
    const text = "id;email;first_name;last_name;Client;Profile;Etat\n1;a@b.fr;Hélène;Séité;Électricité Dupré;Compagnon;Actif\n";
    const bytes = Uint8Array.from([...text].map((ch) => ({ é: 0xe9, É: 0xc9 })[ch as "é"] ?? ch.charCodeAt(0)));
    const [r] = parseTimUsersCsv(decodeCsvBytes(bytes));
    expect(r).toMatchObject({ firstName: "Hélène", lastName: "Séité", company: "Électricité Dupré" });
  });
});
