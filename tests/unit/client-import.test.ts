import { describe, expect, it } from "vitest";
import { formatPhone, phoneKey, phoneVariants } from "@/lib/phone";
import { findHeaderRow, guessMapping, mappingProblem, toRecords } from "@/modules/pro/client-import/columns";
import { decodeText, parseCsv } from "@/modules/pro/client-import/csv";
import { planImport, readCents, readDate, type ExistingClient } from "@/modules/pro/client-import/plan";

const client = (over: Partial<ExistingClient>): ExistingClient => ({
  id: "c1", firstName: "Marie", lastName: "Dupont", phone: "06 12 34 56 78", email: null, notes: null,
  totalVisits: 0, totalSpentCents: 0, lastVisitAt: null, ...over,
});
const statuses = (plan: ReturnType<typeof planImport>) => plan.rows.map((r) => r.status);

describe("Numéros de téléphone", () => {
  it("reconnaît toutes les écritures d'un même numéro", () => {
    for (const p of ["0612345678", "06.12.34.56.78", "+33 6 12 34 56 78", "0033612345678", "+33 (0)6 12 34 56 78", "33612345678"]) {
      expect(phoneKey(p)).toBe("0612345678");
      expect(formatPhone(p)).toBe("06 12 34 56 78");
    }
    expect(phoneKey("+32 470 12 34 56")).toBe("+32470123456");
    expect(phoneVariants("0612345678")).toEqual(expect.arrayContaining(["06 12 34 56 78", "+33612345678", "+33 6 12 34 56 78"]));
  });
});

describe("Lecture du CSV", () => {
  it("gère point-virgule, guillemets, retours à la ligne et sep=", () => {
    expect(parseCsv('\uFEFFNom;Notes\r\n"Dupont; Marie";"Dit ""Mimi""\nThé vert"\r\n')).toEqual([["Nom", "Notes"], ["Dupont; Marie", 'Dit "Mimi"\nThé vert']]);
    expect(parseCsv("sep=,\nNom,Tel\nA,1")).toEqual([["Nom", "Tel"], ["A", "1"]]);
    expect(parseCsv("Nom\tTel\nA\t1")).toEqual([["Nom", "Tel"], ["A", "1"]]);
  });
  it("garde les accents d'un vieil export Windows", () => {
    expect(decodeText(new Uint8Array([0x5a, 0x6f, 0xe9]))).toBe("Zoé");
    expect(decodeText(new TextEncoder().encode("Zoé"))).toBe("Zoé");
  });
});

describe("Colonnes", () => {
  it("reconnaît les titres, même sous un en-tête de logiciel", () => {
    const rows = [["Export du 12/12/2026"], [], ["Nom", "Prénom", "Tél. fixe", "Portable", "Adresse e-mail", "Nb de visites", "Dernière visite", "CA total", "Ville"], ["Dupont", "Marie", "0140000000", "0612345678", "m@test.fr", "3", "01/12/2026", "120", "Paris"]];
    expect(findHeaderRow(rows)).toBe(2);
    expect(guessMapping(rows, 2)).toEqual(["lastName", "firstName", "otherPhone", "phone", "email", "visits", "lastVisit", "spent", null]);
    expect(toRecords(rows, 2, guessMapping(rows, 2))[0]).toMatchObject({ line: 4, lastName: "Dupont", phone: "0612345678", otherPhone: "0140000000" });
  });
  it("reconnaît téléphone et e-mail par leur contenu, sans titres", () => {
    const rows = [["Marie Dupont", "06 12 34 56 78", "m@test.fr"], ["Léa Roy", "0700000000", ""]];
    expect(findHeaderRow(rows)).toBe(-1);
    const mapping = guessMapping(rows, -1);
    expect(mapping).toEqual([null, "phone", "email"]);
    expect(mappingProblem(mapping)).toMatch(/nom/);
  });
  it("un seul numéro est le principal, et un « Nom » seul contient les deux", () => {
    expect(guessMapping([["Nom", "Téléphone"], ["Marie Dupont", "0612345678"]], 0)).toEqual(["fullName", "phone"]);
  });
});

describe("Valeurs", () => {
  it("lit montants et dates", () => {
    expect(["1 234,50 €", "1234.5", "1,234.50", "1.234", "120", "", "abc"].map(readCents)).toEqual([123450, 123450, 123450, 123400, 12000, 0, 0]);
    const now = new Date("2026-12-28T12:00:00Z");
    expect(readDate("03/11/2026 14:30", now)?.toISOString().slice(0, 10)).toBe("2026-11-03");
    expect(readDate("2026-11-03", now)?.toISOString().slice(0, 10)).toBe("2026-11-03");
    for (const bad of ["31/02/2026", "01/01/2030", "hier"]) expect(readDate(bad, now)).toBeNull();
  });
});

describe("Doublons", () => {
  it("retrouve une fiche malgré une autre écriture, et ne remplace rien", () => {
    const plan = planImport([{ line: 2, fullName: "DUPONT Marie", phone: "+33612345678", email: "Marie@Test.fr", notes: "Nouvelle" }], [client({ notes: "Ancienne" })]);
    expect(statuses(plan)).toEqual(["existing"]);
    expect(plan.creations).toEqual([]);
    expect(plan.completions).toEqual([{ id: "c1", data: { email: "marie@test.fr" } }]);
  });
  it("laisse le salon décider quand le numéro est partagé", () => {
    const plan = planImport([{ line: 2, firstName: "Léo", lastName: "Dupont", phone: "0612345678" }], [client({})]);
    expect(statuses(plan)).toEqual(["conflict"]);
    expect(plan.rows[0].detail).toBe("Même téléphone que Marie Dupont");
    expect(plan.creations[0].conflict).toBe(true);
  });
  it("respecte l'ordre du nom dans une colonne unique", () => {
    expect(guessMapping([["Nom et prénom", "Tél"], ["Lemoine Hugo", "0644556677"]], 0)).toEqual(["reversedName", "phone"]);
    const names = planImport([
      { line: 2, reversedName: "De La Tour Antoine", phone: "0600000001" },
      { line: 3, fullName: "Antoine De La Tour", phone: "0600000002" },
      { line: 4, reversedName: "Marie DUPONT", phone: "0600000003" },
    ], []).creations.map((c) => [c.data.firstName, c.data.lastName]);
    expect(names).toEqual([["Antoine", "De La Tour"], ["Antoine", "De La Tour"], ["Marie", "DUPONT"]]);
  });
  it("regroupe les lignes répétées et garde les homonymes", () => {
    const plan = planImport([
      { line: 2, firstName: "Zoé", lastName: "Roy", phone: "612345679" },
      { line: 3, firstName: "Zoe", lastName: "ROY", phone: "06 12 34 56 79", email: "zoe@test.fr" },
      { line: 4, firstName: "Zoé", lastName: "Roy", phone: "0700000000" },
    ], []);
    expect(statuses(plan)).toEqual(["new", "repeated", "new"]);
    expect(plan.creations[0].data).toMatchObject({ phone: "06 12 34 56 79", email: "zoe@test.fr" });
  });
  it("écarte les lignes inutilisables et signale ce qui est illisible", () => {
    const plan = planImport([
      { line: 2, phone: "0612345678" },
      { line: 3, lastName: "Roy" },
      { line: 4, lastName: "Roy", phone: "à demander" },
      { line: 5, lastName: "Roy", phone: "?", otherPhone: "01 40 00 00 00 / 06 11 11 11 11", email: "roy@" },
    ], []);
    expect(statuses(plan)).toEqual(["invalid", "invalid", "invalid", "new"]);
    expect(plan.rows[3]).toMatchObject({ phone: "01 40 00 00 00", detail: "e-mail illisible, laissé de côté" });
  });
  it("traite 5 000 lignes sans attendre", () => {
    const records = Array.from({ length: 5000 }, (_, i) => ({ line: i + 2, fullName: `Client Numéro${i}`, phone: `06${String(i).padStart(8, "0")}` }));
    const start = performance.now();
    expect(planImport(records, []).creations).toHaveLength(5000);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
