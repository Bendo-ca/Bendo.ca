import assert from "node:assert/strict";
import test from "node:test";
import { getSectorProfile } from "@/lib/sectors/profiles";
import {
  DEFAULT_PORTFOLIO_LIMIT,
  MAX_PORTFOLIO_LIMIT,
  isPortfolioView,
  parsePortfolioFilter,
  queryPortfolio,
  residentialAgreement,
  residentialCharge,
  residentialOccupants,
  residentialProperty,
  sectorAgreement,
  sectorCharge,
  sectorOccupants,
  sectorProperty,
  termsFor,
  toCents,
  type PortfolioCharge,
  type PortfolioProperty,
  type ResidentialLookups,
  type SectorLookups,
} from "@/lib/portfolio/model";

const now = new Date("2026-12-28T12:00:00Z");

// --- résidentiel d'origine ----------------------------------------------------------------

test("une propriété à plusieurs logements compte ses logements et ses loyers en cents", () => {
  const row = residentialProperty({
    _id: "p1",
    name: "Triplex Rosemont",
    type: "triplex",
    isMultiUnit: true,
    address: { street: "123 rue Beaubien", city: "Montréal", state: "QC" },
    units: [{ status: "occupied", rentAmount: 1200.5 }, { status: "available", rentAmount: 1100 }, { status: "occupied", rentAmount: 950 }],
  });
  assert.equal(row.spaces, 3);
  assert.equal(row.occupiedSpaces, 2);
  assert.equal(row.inPlaceMonthlyCents, 120050 + 95000);
  assert.equal(row.address, "123 rue Beaubien, Montréal, QC");
  assert.equal(row.kind?.fr, "Triplex");
  assert.equal(row.sector, "residential");
  assert.equal(row.source, "residential");
  assert.equal(row.href, "/dashboard/properties/p1");
  assert.equal(row.status, "active");
});

test("une propriété à logement unique compte un logement ; en attente d'approbation elle l'indique", () => {
  const row = residentialProperty({ _id: "p2", name: "Maison", type: "house", status: "occupied", units: [{ rentAmount: 2000 }], approvalStatus: "pending" });
  assert.equal(row.spaces, 1);
  assert.equal(row.occupiedSpaces, 1);
  assert.equal(row.inPlaceMonthlyCents, 200000);
  assert.equal(row.status, "pending");
});

test("un ancien type de propriété inconnu reste lisible", () => {
  const row = residentialProperty({ _id: "p3", name: "X", type: "garage_double" });
  assert.equal(row.kind?.fr, "Garage double");
});

const residentialLookups: ResidentialLookups = {
  properties: new Map([["p1", { _id: "p1", name: "Triplex Rosemont", isMultiUnit: true, units: [{ _id: "u1", unitNumber: "101" }, { _id: "u2", unitNumber: "102" }] }]]),
  tenants: new Map([
    ["t1", { _id: "t1", firstName: "Marie", lastName: "Tremblay", email: "marie@example.com", phone: "514-555-0100" }],
    ["t2", { _id: "t2", name: "Paul Roy" }],
  ]),
};

test("un bail devient une entente avec le nom du locataire et le numéro du logement", () => {
  const row = residentialAgreement(
    { _id: "l1", propertyId: "p1", unitId: "u2", tenantId: "t1", status: "active", startDate: new Date("2026-01-01T00:00:00Z"), endDate: new Date("2026-12-31T00:00:00Z"), terms: { rentAmount: 1250 } },
    residentialLookups,
  );
  assert.equal(row.partyName, "Marie Tremblay");
  assert.equal(row.propertyName, "Triplex Rosemont");
  assert.equal(row.spaceLabel, "102");
  assert.equal(row.rateCents, 125000);
  assert.equal(row.ratePeriod, "month");
  assert.equal(row.status, "active");
  assert.equal(row.type.fr, "Bail");
  assert.equal(row.href, "/dashboard/leases/l1");
});

test("les statuts de baux se ramènent à actif, à venir ou terminé", () => {
  const status = (value: string) => residentialAgreement({ _id: "x", propertyId: "p1", tenantId: "t1", status: value }, residentialLookups).status;
  assert.equal(status("active"), "active");
  assert.equal(status("draft"), "pending");
  assert.equal(status("pending_signature"), "pending");
  assert.equal(status("expired"), "ended");
  assert.equal(status("terminated"), "ended");
  assert.equal(status("renewed"), "ended");
});

test("un locataire d'origine n'apparaît qu'une fois, même avec plusieurs baux, et se déduit de ses baux", () => {
  const rows = residentialOccupants(
    [
      { _id: "l1", propertyId: "p1", unitId: "u1", tenantId: "t1", status: "expired" },
      { _id: "l2", propertyId: "p1", unitId: "u2", tenantId: "t1", status: "active" },
      { _id: "l3", propertyId: "p1", unitId: "u1", tenantId: "t2", status: "terminated" },
    ],
    residentialLookups,
  );
  assert.equal(rows.length, 2);
  const marie = rows.find((row) => row.id === "t1");
  assert.equal(marie?.name, "Marie Tremblay");
  assert.equal(marie?.status, "active");
  assert.equal(marie?.activeAgreements, 1);
  assert.equal(marie?.spaceLabel, "102");
  assert.equal(marie?.role.fr, "Locataire");
  assert.equal(marie?.email, "marie@example.com");
  assert.equal(rows.find((row) => row.id === "t2")?.status, "former");
});

test("une facture se classe payée, en retard, ouverte ou annulée, en cents", () => {
  const charge = (invoice: Record<string, unknown>) => residentialCharge({ _id: "i", propertyId: "p1", tenantId: "t1", category: "rent", invoiceNumber: "INV-1", ...invoice }, residentialLookups, now) as PortfolioCharge;
  assert.equal(charge({ status: "paid", totalAmount: 1200, amountPaid: 1200, dueDate: new Date("2026-12-01") }).status, "paid");
  assert.equal(charge({ status: "issued", totalAmount: 1200, amountPaid: 0, dueDate: new Date("2026-12-01") }).status, "overdue");
  assert.equal(charge({ status: "issued", totalAmount: 1200, amountPaid: 0, dueDate: new Date("2027-01-01") }).status, "open");
  assert.equal(charge({ status: "cancelled", totalAmount: 1200, amountPaid: 0, dueDate: new Date("2026-12-01") }).status, "void");
  const partial = charge({ status: "partial", totalAmount: 1200.25, amountPaid: 200.1, dueDate: new Date("2026-12-28") });
  assert.equal(partial.status, "open", "échéance aujourd'hui : pas encore en retard");
  assert.equal(partial.amountCents, 120025);
  assert.equal(partial.paidCents, 20010);
  assert.equal(partial.kind.fr, "Loyer");
  assert.equal(partial.partyName, "Marie Tremblay");
});

test("toCents arrondit sans erreur de virgule flottante et ignore les valeurs invalides", () => {
  assert.equal(toCents(19.99), 1999);
  assert.equal(toCents(0.1 + 0.2), 30);
  assert.equal(toCents(undefined), 0);
  assert.equal(toCents("12"), 0);
  assert.equal(toCents(Number.NaN), 0);
});

// --- secteurs du moteur ------------------------------------------------------------------

const profile = getSectorProfile("senior_living")!;
const sectorLookups: SectorLookups = {
  sector: "senior_living",
  organizationId: "org1",
  organizationName: "Entreprise de test",
  profile,
  properties: new Map([["sp1", { _id: "sp1", name: "Villa Ste-Rose", address: { street: "1 rue Principale", city: "Laval", province: "QC" } }]]),
  spaces: new Map([["s1", { _id: "s1", code: "101" }], ["s2", { _id: "s2", code: "102" }]]),
  parties: new Map([["pa1", { _id: "pa1", name: "Jeanne Lavoie", kind: "resident", email: "jeanne@example.com" }]]),
};

test("un immeuble de secteur compte ses espaces occupés et ses loyers en place par mois", () => {
  const row = sectorProperty(
    { _id: "sp1", name: "Villa Ste-Rose", address: { street: "1 rue Principale", city: "Laval", province: "QC" } },
    [{ _id: "s1" }, { _id: "s2" }],
    [
      { spaceId: "s1", status: "active", startDate: new Date("2026-01-01"), rateCents: 300000, ratePeriod: "month" },
      // admission future, terminée et en attente : ne comptent pas
      { spaceId: "s2", status: "active", startDate: new Date("2027-03-01"), rateCents: 100000, ratePeriod: "month" },
      { spaceId: "s2", status: "ended", startDate: new Date("2025-01-01"), endDate: new Date("2025-12-01"), rateCents: 100000, ratePeriod: "month" },
      { spaceId: "s2", status: "pending", startDate: new Date("2026-01-01"), rateCents: 100000, ratePeriod: "month" },
    ],
    sectorLookups,
    now,
  );
  assert.equal(row.spaces, 2);
  assert.equal(row.occupiedSpaces, 1);
  assert.equal(row.inPlaceMonthlyCents, 300000);
  assert.equal(row.address, "1 rue Principale, Laval, QC");
  assert.equal(row.sector, "senior_living");
  assert.equal(row.source, "sector");
  assert.equal(row.organizationName, "Entreprise de test");
  assert.equal(row.href, "/dashboard/sectors/senior_living?tab=properties");
  assert.match(row.key, /^senior_living:org1:sp1$/);
});

test("un loyer annuel est ramené au mois dans les loyers en place", () => {
  const row = sectorProperty({ _id: "sp1", name: "A" }, [{ _id: "s1" }], [{ spaceId: "s1", status: "active", startDate: new Date("2026-01-01"), rateCents: 1_200_000, ratePeriod: "year" }], sectorLookups, now);
  assert.equal(row.inPlaceMonthlyCents, 100000);
});

test("une entente de secteur garde le vocabulaire du secteur et son statut propre", () => {
  const row = sectorAgreement(
    { _id: "a1", propertyId: "sp1", spaceId: "s1", partyId: "pa1", partyName: "Jeanne Lavoie", agreementType: "accommodation", status: "active", startDate: new Date("2026-01-01"), rateCents: 300000, ratePeriod: "month" },
    sectorLookups,
    now,
  );
  assert.equal(row.partyName, "Jeanne Lavoie");
  assert.equal(row.propertyName, "Villa Ste-Rose");
  assert.equal(row.spaceLabel, "101");
  assert.equal(row.type.fr, "Hébergement");
  assert.equal(row.status, "active");
  const planned = sectorAgreement({ _id: "a2", propertyId: "sp1", spaceId: "s1", partyName: "X", agreementType: "accommodation", status: "pending", startDate: new Date("2027-01-01") }, sectorLookups, now);
  assert.equal(planned.status, "pending");
  assert.equal(planned.statusDetail?.fr, "Admission prévue");
  const left = sectorAgreement({ _id: "a3", propertyId: "sp1", spaceId: "s1", partyName: "X", agreementType: "accommodation", status: "ended", startDate: new Date("2025-01-01") }, sectorLookups, now);
  assert.equal(left.status, "ended");
  const expired = sectorAgreement({ _id: "a4", propertyId: "sp1", spaceId: "s1", partyName: "X", agreementType: "accommodation", status: "active", startDate: new Date("2025-01-01"), endDate: new Date("2026-06-01") }, sectorLookups, now);
  assert.equal(expired.status, "ended", "une entente active dont la date de fin est passée est terminée");
});

test("un occupant de secteur reçoit son rôle propre (résident) et son espace", () => {
  const rows = sectorOccupants(
    [
      { _id: "pa1", name: "Jeanne Lavoie", kind: "resident", email: "jeanne@example.com", status: "active" },
      { _id: "pa2", name: "Luc Lavoie", kind: "family_contact", status: "archived" },
    ],
    [{ _id: "a1", propertyId: "sp1", spaceId: "s1", partyId: "pa1", status: "active", startDate: new Date("2026-01-01") }],
    sectorLookups,
    now,
  );
  assert.equal(rows[0].role.fr, "Résident");
  assert.equal(rows[0].propertyName, "Villa Ste-Rose");
  assert.equal(rows[0].spaceLabel, "101");
  assert.equal(rows[0].activeAgreements, 1);
  assert.equal(rows[0].status, "active");
  assert.equal(rows[1].role.fr, "Proche");
  assert.equal(rows[1].status, "former");
  assert.equal(rows[1].propertyName, null);
});

test("des frais de secteur sont déjà en cents ; en retard seulement si la date est passée et le solde non nul", () => {
  const charge = (value: Record<string, unknown>) => sectorCharge({ _id: "c", kind: "accommodation", description: "Décembre", partyId: "pa1", propertyId: "sp1", amountCents: 300000, paidCents: 0, dueDate: new Date("2026-12-01"), status: "pending", ...value }, sectorLookups, now);
  assert.equal(charge({}).status, "overdue");
  assert.equal(charge({ dueDate: new Date("2027-01-01") }).status, "open");
  assert.equal(charge({ status: "paid", paidCents: 300000 }).status, "paid");
  assert.equal(charge({ status: "void" }).status, "void");
  assert.equal(charge({}).amountCents, 300000);
  assert.equal(charge({}).kind.fr, "Hébergement");
  assert.equal(charge({}).partyName, "Jeanne Lavoie");
});

// --- vocabulaire -------------------------------------------------------------------------

test("chaque secteur garde ses mots ; le résidentiel d'origine a les siens", () => {
  assert.equal(termsFor("residential").agreement.fr, "Bail");
  assert.equal(termsFor("residential").party.fr, "Locataire");
  assert.notEqual(termsFor("senior_living").party.fr, termsFor("residential").party.fr);
  assert.equal(termsFor("secteur_inconnu").property.fr, "Propriété");
});

// --- recherche, filtre, tri, pagination --------------------------------------------------

const property = (key: string, sector: PortfolioProperty["sector"], name: string, address = "", status: PortfolioProperty["status"] = "active"): PortfolioProperty => ({
  key,
  id: key,
  source: sector === "residential" ? "residential" : "sector",
  sector,
  name,
  address,
  kind: null,
  spaces: 1,
  occupiedSpaces: 0,
  inPlaceMonthlyCents: 0,
  status,
  href: "/x",
});

const rows = [
  property("a", "residential", "Triplex Rosemont", "123 rue Beaubien, Montréal"),
  property("b", "senior_living", "Villa Ste-Rose", "1 rue Principale, Laval"),
  property("c", "senior_living", "Résidence Éden", "5 boulevard Saint-Martin, Laval"),
  property("d", "commercial", "Tour Élite", "10 rue McGill, Montréal", "archived"),
];

test("le filtre de secteur ne garde que ce secteur mais les pastilles comptent tous les secteurs", () => {
  const page = queryPortfolio("properties", rows, { sector: "senior_living", limit: 50, offset: 0 });
  assert.deepEqual(page.items.map((row) => row.key).sort(), ["b", "c"]);
  assert.equal(page.total, 2);
  assert.deepEqual(page.bySector.map((entry) => [entry.sector, entry.count]), [["senior_living", 2], ["commercial", 1], ["residential", 1]]);
});

test("la recherche ignore les accents et la casse et cherche aussi dans l'adresse", () => {
  assert.deepEqual(queryPortfolio("properties", rows, { q: "eden", limit: 50, offset: 0 }).items.map((row) => row.key), ["c"]);
  assert.deepEqual(queryPortfolio("properties", rows, { q: "MONTREAL", limit: 50, offset: 0 }).items.map((row) => row.key), ["a", "d"]);
  assert.equal(queryPortfolio("properties", rows, { q: "introuvable", limit: 50, offset: 0 }).total, 0);
});

test("les propriétés archivées passent après les actives ; le tri est alphabétique", () => {
  const keys = queryPortfolio("properties", rows, { limit: 50, offset: 0 }).items.map((row) => row.key);
  assert.deepEqual(keys, ["c", "a", "b", "d"]);
});

test("la pagination découpe sans perdre de lignes", () => {
  const first = queryPortfolio("properties", rows, { limit: 3, offset: 0 });
  const second = queryPortfolio("properties", rows, { limit: 3, offset: 3 });
  assert.equal(first.items.length, 3);
  assert.equal(second.items.length, 1);
  assert.equal(first.total, 4);
  assert.deepEqual([...first.items, ...second.items].map((row) => row.key).sort(), ["a", "b", "c", "d"]);
});

test("les frais se trient : en retard d'abord, puis ouverts par échéance, puis payés", () => {
  const charge = (key: string, status: PortfolioCharge["status"], dueDate: string): PortfolioCharge => ({
    key, id: key, source: "sector", sector: "commercial", href: "/x", title: key, kind: { fr: "x", en: "x" }, partyName: null, propertyName: null, dueDate, amountCents: 100, paidCents: 0, status,
  });
  const page = queryPortfolio("charges", [charge("paid", "paid", "2026-01-01"), charge("open2", "open", "2027-02-01"), charge("late", "overdue", "2026-11-01"), charge("open1", "open", "2027-01-01")], { limit: 50, offset: 0 });
  assert.deepEqual(page.items.map((row) => row.key), ["late", "open1", "open2", "paid"]);
  assert.deepEqual(queryPortfolio("charges", page.items, { status: "paid", limit: 50, offset: 0 }).items.map((row) => row.key), ["paid"]);
});

test("les paramètres de l'adresse sont bornés et nettoyés", () => {
  const filter = parsePortfolioFilter(new URLSearchParams("limit=99999&offset=-5&q=%20%20abc%20&sector=senior_living&status="));
  assert.equal(filter.limit, MAX_PORTFOLIO_LIMIT);
  assert.equal(filter.offset, 0);
  assert.equal(filter.q, "abc");
  assert.equal(filter.sector, "senior_living");
  assert.equal(filter.status, null);
  const defaults = parsePortfolioFilter(new URLSearchParams(""));
  assert.equal(defaults.limit, DEFAULT_PORTFOLIO_LIMIT);
  assert.equal(parsePortfolioFilter(new URLSearchParams("limit=0")).limit, 1);
  assert.equal(parsePortfolioFilter(new URLSearchParams("limit=abc")).limit, DEFAULT_PORTFOLIO_LIMIT);
  assert.equal(parsePortfolioFilter(new URLSearchParams(`q=${"x".repeat(500)}`)).q?.length, 100);
});

test("seules les quatre vues connues sont acceptées", () => {
  for (const view of ["properties", "occupants", "agreements", "charges"]) assert.equal(isPortfolioView(view), true);
  for (const view of ["tenants", "", undefined, null, 4, "__proto__"]) assert.equal(isPortfolioView(view), false);
});
