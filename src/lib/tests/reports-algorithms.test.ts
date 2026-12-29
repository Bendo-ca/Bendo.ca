import assert from "node:assert/strict";
import test from "node:test";
import {
  parsePortfolioFilter,
  queryPortfolio,
  residentialApplication,
  sectorWorkRow,
  WORK_VIEW_RECORD_KINDS,
  type PortfolioCharge,
  type PortfolioProperty,
  type ResidentialLookups,
  type SectorLookups,
} from "@/lib/portfolio/model";
import { buildReport, periodRange, reportToCsv, todayInQuebec, type ExpenseLine } from "@/lib/portfolio/reports";
import { getSectorProfile } from "@/lib/sectors/profiles";
import type { PropertySector } from "@/lib/platform/catalog";

// --- périodes --------------------------------------------------------------------------------

test("les périodes : mois, trimestre, année et douze derniers mois (début inclus, fin exclue)", () => {
  assert.deepEqual(periodRange("month", "2026-12-28"), { from: "2026-12-01", to: "2027-01-01" });
  assert.deepEqual(periodRange("month", "2026-02-10"), { from: "2026-02-01", to: "2026-03-01" });
  assert.deepEqual(periodRange("quarter", "2026-12-28"), { from: "2026-10-01", to: "2027-01-01" });
  assert.deepEqual(periodRange("quarter", "2026-03-31"), { from: "2026-01-01", to: "2026-04-01" });
  assert.deepEqual(periodRange("quarter", "2026-04-01"), { from: "2026-04-01", to: "2026-07-01" });
  assert.deepEqual(periodRange("year", "2026-06-15"), { from: "2026-01-01", to: "2027-01-01" });
  assert.deepEqual(periodRange("last12", "2026-12-28"), { from: "2026-01-01", to: "2027-01-01" });
  assert.deepEqual(periodRange("last12", "2026-01-15"), { from: "2025-02-01", to: "2026-02-01" }, "le passage d'une année à l'autre");
  assert.throws(() => periodRange("month", "2026-02-30"), /invalid_today/);
  assert.throws(() => periodRange("month", "hier"), /invalid_today/);
});

test("« aujourd'hui » se lit à Montréal, pas en UTC", () => {
  assert.equal(todayInQuebec(new Date("2027-01-01T04:30:00Z")), "2026-12-31", "23 h 30 le 31 décembre à Montréal");
  assert.equal(todayInQuebec(new Date("2026-07-01T03:30:00Z")), "2026-06-30", "heure d'été");
  assert.equal(todayInQuebec(new Date("2026-12-28T15:00:00Z")), "2026-12-28");
});

// --- rapport ---------------------------------------------------------------------------------

const charge = (overrides: Partial<PortfolioCharge> & { sector: PropertySector }): PortfolioCharge => ({
  key: `k-${Math.random()}`,
  id: "c",
  source: "sector",
  href: "/x",
  title: "Frais",
  kind: { fr: "Loyer", en: "Rent" },
  partyName: null,
  propertyName: null,
  dueDate: "2026-12-05T00:00:00.000Z",
  amountCents: 100000,
  paidCents: 0,
  status: "open",
  ...overrides,
});
const property = (overrides: Partial<PortfolioProperty> & { sector: PropertySector }): PortfolioProperty => ({
  key: `p-${Math.random()}`,
  id: "p",
  source: "sector",
  href: "/x",
  name: "Immeuble",
  address: "",
  kind: null,
  spaces: 10,
  occupiedSpaces: 5,
  inPlaceMonthlyCents: 500000,
  status: "active",
  ...overrides,
});

const TODAY = "2026-12-28";
const base = { period: "month" as const, today: TODAY, expenses: [] as ExpenseLine[], expenseSectors: new Set<PropertySector>() };

test("le facturé, l'encaissé, l'à recevoir et le retard se calculent sur les frais échus dans la période", () => {
  const report = buildReport({
    ...base,
    properties: [],
    charges: [
      charge({ sector: "senior_living", amountCents: 350000, paidCents: 350000, status: "paid" }),
      charge({ sector: "senior_living", amountCents: 50000, paidCents: 20000, status: "overdue", dueDate: "2026-12-10T00:00:00.000Z" }),
      charge({ sector: "senior_living", amountCents: 30000, paidCents: 0, status: "open", dueDate: "2026-12-30T00:00:00.000Z" }),
      charge({ sector: "senior_living", amountCents: 99999, paidCents: 0, status: "void" }),
      charge({ sector: "senior_living", amountCents: 70000, paidCents: 0, status: "overdue", dueDate: "2026-11-30T00:00:00.000Z" }),
      charge({ sector: "senior_living", amountCents: 70000, paidCents: 0, status: "open", dueDate: "2027-01-01T00:00:00.000Z" }),
      charge({ sector: "senior_living", amountCents: 70000, paidCents: 0, status: "open", dueDate: null }),
    ],
  });
  const line = report.lines.find((entry) => entry.sector === "senior_living")!;
  assert.equal(line.chargeCount, 3, "ni l'annulé, ni novembre, ni janvier, ni sans échéance");
  assert.equal(line.billedCents, 430000);
  assert.equal(line.collectedCents, 370000);
  assert.equal(line.outstandingCents, 60000, "30 000 + (50 000 − 20 000)");
  assert.equal(line.overdueCents, 30000, "50 000 − 20 000");
  assert.deepEqual(report.range, { from: "2026-12-01", to: "2027-01-01" });
});

test("l'encaissé ne dépasse jamais le facturé, et les montants fautifs ne font rien d'étrange", () => {
  const report = buildReport({
    ...base,
    properties: [],
    charges: [
      charge({ sector: "commercial", amountCents: 10000, paidCents: 25000, status: "paid" }),
      charge({ sector: "commercial", amountCents: Number.NaN, paidCents: -5, status: "open" }),
    ],
  });
  const line = report.lines[0];
  assert.equal(line.billedCents, 10000);
  assert.equal(line.collectedCents, 10000);
  assert.equal(line.outstandingCents, 0);
});

test("l'occupation compte les immeubles gérés (pas les archivés), à la date du jour", () => {
  const report = buildReport({
    ...base,
    charges: [],
    properties: [
      property({ sector: "residential", spaces: 4, occupiedSpaces: 3, inPlaceMonthlyCents: 400000 }),
      property({ sector: "residential", spaces: 2, occupiedSpaces: 1, inPlaceMonthlyCents: 90000 }),
      property({ sector: "residential", spaces: 3, occupiedSpaces: 1, inPlaceMonthlyCents: 10000, status: "pending" }),
      property({ sector: "residential", spaces: 50, occupiedSpaces: 50, status: "archived" }),
      property({ sector: "student_housing", spaces: 0, occupiedSpaces: 0, inPlaceMonthlyCents: 0 }),
    ],
  });
  const residential = report.lines.find((entry) => entry.sector === "residential")!;
  assert.equal(residential.spaces, 9, "l'immeuble en attente d'approbation compte, l'archivé non");
  assert.equal(residential.occupiedSpaces, 5);
  assert.equal(residential.occupancyRate, 0.556);
  assert.equal(residential.inPlaceMonthlyCents, 500000);
  assert.equal(report.lines.find((entry) => entry.sector === "student_housing")!.occupancyRate, null, "aucun espace : pas de taux");
  assert.equal(report.total.spaces, 9);
});

test("les dépenses : connues par secteur, jamais inventées pour le résidentiel d'origine, total sans résultat tant qu'il en manque", () => {
  const charges = [
    charge({ sector: "senior_living", amountCents: 100000, paidCents: 100000, status: "paid" }),
    charge({ sector: "residential", source: "residential", amountCents: 200000, paidCents: 150000, status: "overdue" }),
  ];
  const expenses: ExpenseLine[] = [
    { sector: "senior_living", date: "2026-12-03", amountCents: 30000 },
    { sector: "senior_living", date: "2026-12-20", amountCents: 20000 },
    { sector: "senior_living", date: "2026-11-30", amountCents: 999999 },
    { sector: "senior_living", date: null, amountCents: 5 },
  ];
  const partial = buildReport({ ...base, charges, properties: [], expenses, expenseSectors: new Set<PropertySector>(["senior_living", "residential"]) });
  const senior = partial.lines.find((entry) => entry.sector === "senior_living")!;
  const residential = partial.lines.find((entry) => entry.sector === "residential")!;
  assert.equal(senior.expensesCents, 50000);
  assert.equal(senior.netCents, 50000);
  assert.equal(residential.expensesCents, null, "une ligne d'origine : dépenses inconnues, même si le secteur du moteur les offre");
  assert.equal(residential.netCents, null);
  assert.equal(partial.total.expensesComplete, false);
  assert.equal(partial.total.netCents, null);

  const complete = buildReport({ ...base, charges: [charges[0]], properties: [], expenses, expenseSectors: new Set<PropertySector>(["senior_living"]) });
  assert.equal(complete.total.expensesComplete, true);
  assert.equal(complete.total.expensesCents, 50000);
  assert.equal(complete.total.netCents, 50000);

  const none = buildReport({ ...base, charges: [charges[0]], properties: [], expenses: [], expenseSectors: new Set<PropertySector>(["senior_living"]) });
  assert.equal(none.lines[0].expensesCents, 0, "un secteur suivi sans dépense : zéro est une réponse");

  const unknownSector = buildReport({ ...base, charges: [charges[0]], properties: [], expenses: [], expenseSectors: new Set<PropertySector>() });
  assert.equal(unknownSector.lines[0].expensesCents, null, "secteur sans suivi des dépenses : inconnu, pas zéro");
});

test("un rapport vide reste valide, et les secteurs sont triés par montant facturé", () => {
  const empty = buildReport({ ...base, charges: [], properties: [] });
  assert.deepEqual(empty.lines, []);
  assert.equal(empty.total.billedCents, 0);
  assert.equal(empty.total.occupancyRate, null);
  assert.equal(empty.total.expensesComplete, true);

  const report = buildReport({
    ...base,
    properties: [],
    charges: [charge({ sector: "commercial", amountCents: 1000 }), charge({ sector: "industrial", amountCents: 9000 }), charge({ sector: "residential", amountCents: 5000 })],
  });
  assert.deepEqual(report.lines.map((entry) => entry.sector), ["industrial", "residential", "commercial"]);
});

test("l'export CSV : séparateur « ; », virgule décimale, aucune formule, « vide » pour inconnu", () => {
  const report = buildReport({
    ...base,
    properties: [property({ sector: "senior_living", spaces: 4, occupiedSpaces: 3, inPlaceMonthlyCents: 123456 })],
    charges: [charge({ sector: "senior_living", amountCents: 123456, paidCents: 100000, status: "overdue", dueDate: "2026-12-02T00:00:00.000Z" })],
    expenseSectors: new Set<PropertySector>(["senior_living"]),
    expenses: [{ sector: "senior_living", date: "2026-12-04", amountCents: 1050 }],
  });
  const csv = reportToCsv(report, (sector) => (sector === "senior_living" ? "Résidences pour aînés" : sector), "fr");
  assert.ok(csv.startsWith("\ufeffSecteur;Facturé ($);"), "BOM puis en-têtes français");
  const rows = csv.trim().split("\r\n");
  assert.equal(rows.length, 3, "en-têtes, un secteur, un total");
  assert.equal(rows[1].split(";")[0], "Résidences pour aînés");
  assert.equal(rows[1].split(";")[1], "1234,56");
  assert.equal(rows[1].split(";")[5], "10,50");
  assert.equal(rows[1].split(";")[9], "75,0", "taux en pourcentage");
  assert.ok(rows[2].startsWith("Total;1234,56;1000,00;"));
  const english = reportToCsv(report, () => "x", "en");
  assert.ok(english.includes("Billed ($)"));

  const evil = reportToCsv(report, () => "=HYPERLINK(\"http://x\")", "fr");
  assert.ok(!evil.split("\r\n")[1].startsWith("="), "une cellule ne commence jamais par =");
  assert.ok(evil.includes("\"'=HYPERLINK(\"\"http://x\"\")\""));

  const unknown = reportToCsv(buildReport({ ...base, properties: [], charges: [charge({ sector: "commercial" })] }), () => "Commercial", "fr");
  assert.equal(unknown.trim().split("\r\n")[1].split(";")[5], "", "dépenses inconnues : cellule vide, pas 0");
});

// --- candidatures ----------------------------------------------------------------------------

const lookups: ResidentialLookups = {
  properties: new Map([["p1", { _id: "p1", name: "Triplex Papineau", isMultiUnit: true, units: [{ _id: "u1", unitNumber: "3" }] }]]),
  tenants: new Map(),
};

test("une candidature d'origine ne montre que son résumé : jamais courriel, téléphone, naissance, revenu ni NAS", () => {
  const row = residentialApplication(
    {
      _id: "a1", propertyId: "p1", unitId: "u1", status: "under_review", source: "public_checkout", createdAt: new Date("2026-12-20T00:00:00Z"),
      personalInfo: { firstName: "Nadia", lastName: "Roy", email: "nadia@secret.example", phone: "514-555-0199", dateOfBirth: new Date("1990-01-01"), ssn: "123-456-789" },
      employmentInfo: { income: 99999 }, emergencyContacts: [{ name: "Contact secret" }],
    },
    lookups,
  );
  assert.equal(row.workKind, "application");
  assert.equal(row.title, "Nadia Roy");
  assert.equal(row.propertyName, "Triplex Papineau");
  assert.equal(row.spaceLabel, "3");
  assert.equal(row.status, "open");
  assert.equal(row.statusDetail?.fr, "En examen");
  assert.equal(row.category?.fr, "Vitrine publique");
  assert.equal(row.partyName, null, "un candidat n'est pas encore un occupant");
  const text = JSON.stringify(row);
  for (const secret of ["secret.example", "514-555-0199", "123-456-789", "99999", "1990", "Contact secret"]) assert.ok(!text.includes(secret), `${secret} ne doit pas paraître`);
});

test("les états d'une candidature : à décider, acceptée, refusée ou retirée", () => {
  const status = (value: string) => residentialApplication({ _id: "a", propertyId: "p1", status: value, personalInfo: { firstName: "A", lastName: "B" } }, lookups).status;
  assert.deepEqual(["submitted", "under_review", "approved", "rejected", "withdrawn", "inconnu"].map(status), ["open", "open", "done", "closed", "closed", "open"]);
});

const engine = (sector: PropertySector): SectorLookups => ({
  sector,
  organizationId: "org1",
  organizationName: "Entreprise de test",
  profile: getSectorProfile(sector)!,
  properties: new Map([["sp1", { _id: "sp1", name: "Résidence du Parc" }]]),
  spaces: new Map([["s1", { _id: "s1", code: "12" }]]),
  parties: new Map(),
});

test("les candidatures du moteur : demande d'admission, liste d'attente et demande de réservation", () => {
  const student = sectorWorkRow({ _id: "r1", kind: "application", title: "Demande d'admission Léa", status: "accepted", propertyId: "sp1", sortDate: new Date("2026-12-01T00:00:00Z"), data: {} }, engine("student_housing"))!;
  assert.equal(student.workKind, "application");
  assert.equal(student.status, "done");
  assert.equal(student.statusDetail?.fr, "Acceptée");
  assert.equal(student.category?.fr, "Demande d'admission", "le genre de demande du secteur");
  assert.equal(student.propertyName, "Résidence du Parc");

  const senior = sectorWorkRow({ _id: "r2", kind: "waitlist_entry", title: "Marcel", status: "offered", data: {} }, engine("senior_living"))!;
  assert.equal(senior.status, "open");
  assert.equal(senior.category?.fr, "Liste d'attente");

  const hotel = sectorWorkRow({ _id: "r3", kind: "inquiry", title: "Client", status: "lost", data: {} }, engine("hospitality"))!;
  assert.equal(hotel.status, "closed");

  assert.equal(sectorWorkRow({ _id: "r4", kind: "waitlist_entry", title: "x", status: "waiting", data: {} }, engine("student_housing")), null, "un secteur qui n'offre pas ce genre ne le montre pas");
  assert.deepEqual(WORK_VIEW_RECORD_KINDS.applications, ["application", "waitlist_entry", "inquiry"]);
  assert.equal(sectorWorkRow({ _id: "r5", kind: "work_order", title: "x", status: "open", data: {} }, engine("student_housing"))!.workKind, "maintenance", "les autres vues restent séparées");
});

test("la vue des candidatures : à décider d'abord, la plus récente en premier, recherche sans accents", () => {
  const a = residentialApplication({ _id: "a", propertyId: "p1", status: "submitted", createdAt: new Date("2026-12-01T00:00:00Z"), personalInfo: { firstName: "Éloïse", lastName: "Ancienne" } }, lookups);
  const b = residentialApplication({ _id: "b", propertyId: "p1", status: "submitted", createdAt: new Date("2026-12-20T00:00:00Z"), personalInfo: { firstName: "Bruno", lastName: "Récent" } }, lookups);
  const c = residentialApplication({ _id: "c", propertyId: "p1", status: "approved", createdAt: new Date("2026-12-25T00:00:00Z"), personalInfo: { firstName: "Camille", lastName: "Acceptée" } }, lookups);
  const d = residentialApplication({ _id: "d", propertyId: "p1", status: "rejected", createdAt: new Date("2026-12-26T00:00:00Z"), personalInfo: { firstName: "Denis", lastName: "Refusé" } }, lookups);
  const all = queryPortfolio("applications", [d, a, c, b], parsePortfolioFilter(new URLSearchParams()));
  assert.deepEqual(all.items.map((row) => row.id), ["b", "a", "c", "d"]);
  assert.deepEqual(queryPortfolio("applications", [a, b, c, d], parsePortfolioFilter(new URLSearchParams("q=eloise"))).items.map((row) => row.id), ["a"]);
  assert.deepEqual(queryPortfolio("applications", [a, b, c, d], parsePortfolioFilter(new URLSearchParams("status=closed"))).items.map((row) => row.id), ["d"]);
});
