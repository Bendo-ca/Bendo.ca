import assert from "node:assert/strict";
import test from "node:test";
import { ENGINE_SECTORS, getSectorProfile } from "@/lib/sectors/profiles";
import { residentialProfile } from "@/lib/sectors/profiles/residential";
import type { SectorLookups } from "@/lib/portfolio/model";
import {
  isLegacyLinked,
  portalAgreement,
  portalCharge,
  portalTotals,
  remainingCents,
  simulatedReceiptId,
  sortPortalAgreements,
  sortPortalCharges,
  splitPersonName,
  type PortalAgreement,
  type PortalCharge,
} from "@/lib/portal/model";
import { INVITE_PARTY_ACTION } from "@/lib/sectors/profiles/helpers";
import { ACTION_ACCESS } from "@/lib/sectors/action-access";

const now = new Date("2026-12-28T12:00:00Z");

const lookups: SectorLookups = {
  sector: "senior_living",
  organizationId: "org1",
  organizationName: "Entreprise de test",
  profile: getSectorProfile("senior_living")!,
  properties: new Map([["sp1", { _id: "sp1", name: "Villa Ste-Rose", address: { street: "1 rue Principale", city: "Laval", province: "QC" }, notes: "NOTE INTERNE" }]]),
  spaces: new Map([["s1", { _id: "s1", code: "101" }]]),
  parties: new Map([["pa1", { _id: "pa1", name: "Jeanne Lavoie", kind: "resident", email: "jeanne@example.com" }]]),
};

const charge = (overrides: Record<string, unknown> = {}) => ({
  _id: "c1",
  propertyId: "sp1",
  partyId: "pa1",
  description: "Hébergement décembre",
  kind: "rent",
  amountCents: 250000,
  paidCents: 0,
  status: "pending",
  dueDate: new Date("2027-01-01T00:00:00Z"),
  ...overrides,
});

test("une fiche copiée des écrans d'origine est reconnue et ne passe jamais au portail", () => {
  assert.equal(isLegacyLinked({ legacyRef: "Lease:abc" }), true);
  assert.equal(isLegacyLinked({ reference: "legacy:Invoice:abc" }), true);
  assert.equal(isLegacyLinked({ reference: "  LEGACY:Invoice:abc" }), true);
  assert.equal(isLegacyLinked({ legacyRef: "   " }), false);
  assert.equal(isLegacyLinked({ reference: "INV-2026-001" }), false);
  assert.equal(isLegacyLinked({}), false);
});

test("le solde à payer vaut le montant moins ce qui est payé, jamais négatif, et zéro si payé ou annulé", () => {
  assert.equal(remainingCents(100000, 0, "open"), 100000);
  assert.equal(remainingCents(100000, 40000, "overdue"), 60000);
  assert.equal(remainingCents(100000, 150000, "open"), 0);
  assert.equal(remainingCents(100000, -5, "open"), 100000);
  assert.equal(remainingCents(100000, 0, "paid"), 0);
  assert.equal(remainingCents(100000, 0, "void"), 0);
});

test("un frais à venir ou en retard est payable, un frais payé, annulé ou à zéro ne l'est pas", () => {
  assert.equal(portalCharge(charge(), lookups, now, true).canPay, true);
  assert.equal(portalCharge(charge(), lookups, now, true).status, "open");
  const late = portalCharge(charge({ dueDate: new Date("2026-12-01T00:00:00Z") }), lookups, now, true);
  assert.equal(late.status, "overdue");
  assert.equal(late.canPay, true);
  assert.equal(portalCharge(charge({ status: "paid", paidCents: 250000 }), lookups, now, true).canPay, false);
  assert.equal(portalCharge(charge({ status: "void" }), lookups, now, true).canPay, false);
  assert.equal(portalCharge(charge({ amountCents: 0 }), lookups, now, true).canPay, false);
  assert.equal(portalCharge(charge(), lookups, now, false).canPay, false, "sans paiements disponibles, rien n'est payable");
});

test("le frais du portail garde le vocabulaire du secteur et n'expose aucun champ interne", () => {
  const row = portalCharge(charge({ notes: "SECRET", createdBy: "u1", legacyRef: undefined }), lookups, now, true);
  assert.equal(row.sector, "senior_living");
  assert.equal(row.organizationName, "Entreprise de test");
  assert.equal(row.propertyName, "Villa Ste-Rose");
  assert.equal(row.amountCents, 250000);
  assert.equal(row.remainingCents, 250000);
  const text = JSON.stringify(row);
  assert.ok(!text.includes("SECRET"));
  assert.ok(!text.includes("createdBy"));
  assert.ok(!text.includes("href"));
});

test("l'entente du portail donne l'adresse et le local sans notes internes ni fiche de l'occupant", () => {
  const row = portalAgreement(
    { _id: "a1", propertyId: "sp1", spaceId: "s1", partyId: "pa1", partyName: "Jeanne Lavoie", agreementType: "accommodation", status: "active", startDate: new Date("2026-01-01"), rateCents: 300000, ratePeriod: "month", notes: "SECRET" },
    lookups,
    now,
  );
  assert.equal(row.propertyName, "Villa Ste-Rose");
  assert.equal(row.address, "1 rue Principale, Laval, QC");
  assert.equal(row.spaceLabel, "101");
  assert.equal(row.rateCents, 300000);
  assert.equal(row.status, "active");
  const text = JSON.stringify(row);
  assert.ok(!text.includes("SECRET"));
  assert.ok(!text.includes("NOTE INTERNE"));
  assert.ok(!text.includes("jeanne@example.com"));
});

test("les totaux ne comptent que les frais à payer et séparent ceux en retard", () => {
  const rows = [
    portalCharge(charge({ _id: "c1" }), lookups, now, true),
    portalCharge(charge({ _id: "c2", dueDate: new Date("2026-11-01T00:00:00Z"), amountCents: 100000, paidCents: 25000 }), lookups, now, true),
    portalCharge(charge({ _id: "c3", status: "paid", paidCents: 250000 }), lookups, now, true),
    portalCharge(charge({ _id: "c4", status: "void" }), lookups, now, true),
  ];
  const totals = portalTotals(rows);
  assert.equal(totals.openCount, 1);
  assert.equal(totals.overdueCount, 1);
  assert.equal(totals.overdueCents, 75000);
  assert.equal(totals.dueCents, 250000 + 75000);
});

test("les frais se trient : en retard d'abord, puis à venir, puis payés du plus récent au plus ancien", () => {
  const rows = [
    portalCharge(charge({ _id: "paid-old", status: "paid", paidCents: 250000, dueDate: new Date("2026-01-01T00:00:00Z") }), lookups, now, true),
    portalCharge(charge({ _id: "open-late", dueDate: new Date("2027-03-01T00:00:00Z") }), lookups, now, true),
    portalCharge(charge({ _id: "overdue", dueDate: new Date("2026-10-01T00:00:00Z") }), lookups, now, true),
    portalCharge(charge({ _id: "open-soon", dueDate: new Date("2027-01-01T00:00:00Z") }), lookups, now, true),
    portalCharge(charge({ _id: "paid-new", status: "paid", paidCents: 250000, dueDate: new Date("2026-11-01T00:00:00Z") }), lookups, now, true),
  ];
  assert.deepEqual(sortPortalCharges(rows).map((c: PortalCharge) => c.id), ["overdue", "open-soon", "open-late", "paid-new", "paid-old"]);
});

test("les ententes se trient : en cours, à venir, puis terminées", () => {
  const base = { id: "", organizationId: "o", organizationName: "O", sector: "senior_living", propertyName: "P", address: "", spaceLabel: "1", type: { fr: "x", en: "x" }, statusDetail: null, endDate: null, rateCents: 0, ratePeriod: "month" } as const;
  const rows: PortalAgreement[] = [
    { ...base, id: "ended", status: "ended", startDate: "2025-01-01" },
    { ...base, id: "pending", status: "pending", startDate: "2027-01-01" },
    { ...base, id: "active", status: "active", startDate: "2026-01-01" },
  ];
  assert.deepEqual(sortPortalAgreements(rows).map((a) => a.id), ["active", "pending", "ended"]);
});

test("le reçu d'un paiement simulé est reconnaissable et le nom d'un occupant se sépare en prénom et nom", () => {
  assert.equal(simulatedReceiptId("ab12"), "sim_ab12");
  assert.deepEqual(splitPersonName("Jeanne Lavoie"), { firstName: "Jeanne", lastName: "Lavoie" });
  assert.deepEqual(splitPersonName("  Marie-Ève   de la Croix "), { firstName: "Marie-Ève", lastName: "de la Croix" });
  assert.deepEqual(splitPersonName("Cher"), { firstName: "Cher", lastName: "—" });
  assert.deepEqual(splitPersonName("   "), { firstName: "Occupant", lastName: "—" });
});

test("l'action « Inviter au portail » est offerte partout sauf à l'hôtel, avec le droit d'écriture sur l'occupation (le gestionnaire est vérifié par le parcours de bout en bout)", () => {
  assert.equal(INVITE_PARTY_ACTION.id, "invite-party");
  assert.deepEqual(ACTION_ACCESS["invite-party"], { area: "occupancy", level: "write" });
  const profiles = [...ENGINE_SECTORS.map((sector) => [sector, getSectorProfile(sector)!] as const), ["residential", residentialProfile] as const];
  assert.equal(profiles.length, 8);
  for (const [sector, profile] of profiles) {
    const inProfile = profile.actions.some((action) => action.id === "invite-party");
    assert.equal(inProfile, sector !== "hospitality", `${sector}: l'action doit être dans le profil sauf à l'hôtel`);
  }
});
