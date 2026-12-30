import assert from "node:assert/strict";
import test from "node:test";
import {
  deriveSpaceStatus,
  legacyRefs,
  mapBuildingType,
  mapChargeKind,
  mapChargeStatus,
  mapCountry,
  mapLeaseStatus,
  mapSpaceType,
  newCopyReport,
  planOwnerCopy,
  countPlan,
  type OwnerBundle,
  type LegacyInvoice,
  type LegacyLease,
  type LegacyProperty,
  type LegacyTenant,
} from "@/lib/portfolio/copy-model";
import { hideCopiedLegacy } from "@/lib/portfolio/model";
import { residentialProfile } from "@/lib/sectors/profiles/residential";
import { validateFields } from "@/lib/sectors/validation";

const NOW = new Date("2026-06-15T12:00:00Z");
const ORG = "a".repeat(24);

function counter() {
  let n = 0;
  return () => `${(++n).toString(16).padStart(24, "0")}`;
}

const property = (overrides: Partial<LegacyProperty> = {}): LegacyProperty => ({
  _id: "p1",
  name: "Immeuble Papineau",
  type: "triplex",
  ownerId: "owner1",
  managerId: "owner1",
  status: "occupied",
  yearBuilt: 1962,
  address: { street: "123 rue Papineau", city: "Montréal", state: "QC", zipCode: "H2K 4J5", country: "Canada" },
  units: [
    { _id: "u1", unitNumber: "1", unitType: "apartment", bedrooms: 2, bathrooms: 1, floor: 1, squareFootage: 800, rentAmount: 1200.5, status: "occupied" },
    { _id: "u2", unitNumber: "2", unitType: "apartment", bedrooms: 1, bathrooms: 1, floor: 2, squareFootage: 600, rentAmount: 950, status: "available" },
  ],
  ...overrides,
});

const lease = (overrides: Partial<LegacyLease> = {}): LegacyLease => ({
  _id: "l1",
  propertyId: "p1",
  unitId: "u1",
  tenantId: "t1",
  status: "active",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  leaseNumber: "L-001",
  terms: { rentAmount: 1200.5, securityDeposit: 0, lateFee: 0, petDeposit: 0, utilities: ["heating"], paymentConfig: { rentDueDay: 5 } },
  ...overrides,
});

const tenant = (overrides: Partial<LegacyTenant> = {}): LegacyTenant => ({ _id: "t1", firstName: "Léa", lastName: "Tremblay", email: "Lea@Example.com", phone: "514-555-0100", ...overrides });

const invoice = (overrides: Partial<LegacyInvoice> = {}): LegacyInvoice => ({
  _id: "i1",
  leaseId: "l1",
  propertyId: "p1",
  unitId: "u1",
  tenantId: "t1",
  category: "rent",
  invoiceNumber: "INV-1",
  issueDate: "2026-06-01",
  dueDate: "2026-06-05",
  status: "paid",
  totalAmount: 1200.5,
  amountPaid: 1200.5,
  lastPaymentDate: "2026-06-04",
  ...overrides,
});

function bundle(overrides: Partial<OwnerBundle> = {}): OwnerBundle {
  return {
    organizationId: ORG,
    existing: new Map(),
    properties: [property()],
    leases: [lease()],
    tenants: new Map([["t1", tenant()]]),
    invoices: [invoice()],
    now: NOW,
    ...overrides,
  };
}

test("les types d'immeuble, de logement, de bail et de frais ont les bonnes correspondances", () => {
  assert.deepEqual(mapBuildingType("duplex"), { buildingType: "duplex", nonResidential: false, unmapped: false });
  assert.equal(mapBuildingType("apartment").buildingType, "multi_unit");
  assert.equal(mapBuildingType("commercial").nonResidential, true);
  assert.equal(mapBuildingType("castle").unmapped, true);
  assert.equal(mapBuildingType(undefined).unmapped, false);

  assert.equal(mapSpaceType({ unitType: "studio", bedrooms: 0 }), "studio");
  assert.equal(mapSpaceType({ bedrooms: 0 }), "studio");
  assert.equal(mapSpaceType({ bedrooms: 1 }), "three_and_half");
  assert.equal(mapSpaceType({ bedrooms: 2 }), "four_and_half");
  assert.equal(mapSpaceType({ bedrooms: 3 }), "five_and_half");
  assert.equal(mapSpaceType({ bedrooms: 6 }), "six_and_half_plus");
  assert.equal(mapSpaceType({ unitType: "room", bedrooms: 1 }), "room");
  assert.equal(mapSpaceType({ unitType: "house", bedrooms: 3 }), "whole_house");

  assert.deepEqual(mapLeaseStatus("pending"), { status: "pending_signature", pendingMapped: true, unknown: false });
  assert.equal(mapLeaseStatus("active").status, "active");
  assert.equal(mapLeaseStatus("terminated").status, "terminated");
  assert.deepEqual(mapLeaseStatus("weird"), { status: "draft", pendingMapped: false, unknown: true });

  assert.equal(mapChargeKind("rent").kind, "rent");
  assert.equal(mapChargeKind("electricity").kind, "utility");
  assert.deepEqual(mapChargeKind("moving_fee"), { kind: "other", unmapped: true });
  assert.deepEqual(mapChargeKind("other"), { kind: "other", unmapped: false });

  assert.equal(mapChargeStatus({ status: "cancelled", totalAmount: 10, amountPaid: 0 }), "void");
  assert.equal(mapChargeStatus({ status: "paid", totalAmount: 10, amountPaid: 10 }), "paid");
  assert.equal(mapChargeStatus({ status: "issued", totalAmount: 10, amountPaid: 10 }), "paid");
  assert.equal(mapChargeStatus({ status: "partial", totalAmount: 10, amountPaid: 4 }), "pending");
  assert.equal(mapChargeStatus({ status: "overdue", totalAmount: 10, amountPaid: 0 }), "pending");

  assert.equal(mapCountry("Canada"), "CA");
  assert.equal(mapCountry("us"), "US");
  assert.equal(mapCountry(undefined), "CA");
});

test("le statut d'un logement vient des baux actifs, sauf maintenance et indisponible", () => {
  const active = [{ status: "active", start: new Date("2026-01-01"), end: new Date("2026-12-31") }];
  assert.equal(deriveSpaceStatus("available", active, NOW), "occupied");
  assert.equal(deriveSpaceStatus("available", [], NOW), "vacant");
  assert.equal(deriveSpaceStatus("available", [{ status: "active", start: new Date("2027-01-01"), end: null }], NOW), "reserved");
  assert.equal(deriveSpaceStatus("available", [{ status: "expired", start: new Date("2025-01-01"), end: new Date("2025-12-31") }], NOW), "vacant");
  assert.equal(deriveSpaceStatus("maintenance", active, NOW), "maintenance");
  assert.equal(deriveSpaceStatus("unavailable", active, NOW), "offline");
});

test("la copie d'un propriétaire : tout est converti en cents, relié et marqué de son origine", () => {
  const report = newCopyReport("dry-run");
  const plan = planOwnerCopy(bundle(), report, counter());
  countPlan(report, plan);

  assert.equal(plan.properties.length, 1);
  assert.equal(plan.spaces.length, 2);
  assert.equal(plan.parties.length, 1);
  assert.equal(plan.agreements.length, 1);
  assert.equal(plan.charges.length, 1);

  const [prop] = plan.properties;
  assert.equal(prop.legacyRef, "Property:p1");
  assert.equal(prop.organizationId, ORG);
  assert.equal(prop.sector, "residential");
  assert.equal((prop.address as Record<string, string>).province, "QC");
  assert.equal((prop.address as Record<string, string>).country, "CA");
  assert.equal((prop.attributes as Record<string, unknown>).buildingType, "triplex");
  assert.equal((prop.attributes as Record<string, unknown>).yearBuilt, 1962);

  const space1 = plan.spaces.find((space) => space.legacyRef === "Property:p1:unit:u1")!;
  assert.equal(space1.propertyId, prop._id);
  assert.equal(space1.spaceType, "four_and_half");
  assert.equal(space1.listRateCents, 120050);
  assert.equal(space1.status, "occupied");
  assert.equal(plan.spaces.find((space) => space.legacyRef === "Property:p1:unit:u2")!.status, "vacant");

  const party = plan.parties[0];
  assert.equal(party.name, "Léa Tremblay");
  assert.equal(party.email, "lea@example.com");
  assert.equal(party.userId, "t1", "le compte de connexion du locataire est conservé");
  assert.equal(party.kind, "tenant");

  const agreement = plan.agreements[0];
  assert.equal(agreement.partyId, party._id);
  assert.equal(agreement.spaceId, space1._id);
  assert.equal(agreement.rateCents, 120050);
  assert.equal(agreement.depositCents, 0);
  assert.equal((agreement.terms as Record<string, unknown>).paymentDay, 5);
  assert.equal(agreement.legacyRef, "Lease:l1");

  const charge = plan.charges[0];
  assert.equal(charge.reference, "legacy:Invoice:i1");
  assert.equal(charge.amountCents, 120050);
  assert.equal(charge.paidCents, 120050);
  assert.equal(charge.status, "paid");
  assert.equal(charge.kind, "rent");
  assert.equal(charge.agreementId, agreement._id);
  assert.equal(charge.spaceId, space1._id);

  assert.deepEqual(report.counts.properties, { toCreate: 1, existing: 0 });
  assert.deepEqual(report.counts.charges, { toCreate: 1, existing: 0 });
  assert.deepEqual(report.warnings, {});
});

test("un locataire dont tous les baux sont terminés est copié comme ancien locataire (archivé)", () => {
  const status = (leases: LegacyLease[]) => planOwnerCopy(bundle({ leases }), newCopyReport("dry-run"), counter()).parties[0].status;
  assert.equal(status([lease({ status: "active" })]), "active");
  assert.equal(status([lease({ status: "pending" })]), "active");
  assert.equal(status([lease({ status: "draft" })]), "active");
  assert.equal(status([lease({ status: "terminated" })]), "archived");
  assert.equal(status([lease({ status: "expired" }), lease({ _id: "l9", status: "renewed" })]), "archived");
  assert.equal(status([lease({ status: "expired" }), lease({ _id: "l9", status: "active" })]), "active");
});

test("tout ce qui est copié respecte le profil résidentiel du moteur", () => {
  const report = newCopyReport("dry-run");
  const plan = planOwnerCopy(bundle(), report, counter());
  const ids = (list: readonly { id: string }[]) => list.map((entry) => entry.id);

  for (const prop of plan.properties) {
    const result = validateFields(residentialProfile.propertyFields, prop.attributes);
    assert.equal(result.ok, true, JSON.stringify(result));
  }
  for (const space of plan.spaces) {
    assert.ok(ids(residentialProfile.spaceTypes).includes(String(space.spaceType)));
    const result = validateFields(residentialProfile.spaceFields, { bedrooms: (space.attributes as Record<string, unknown>).bedrooms, bathrooms: (space.attributes as Record<string, unknown>).bathrooms });
    assert.equal(result.ok, true, JSON.stringify(result));
  }
  for (const party of plan.parties) assert.ok(ids(residentialProfile.partyKinds).includes(String(party.kind)));
  for (const agreement of plan.agreements) {
    assert.ok(ids(residentialProfile.agreementTypes).includes(String(agreement.agreementType)));
    assert.ok(ids(residentialProfile.agreementStatuses).includes(String(agreement.status)));
  }
  for (const charge of plan.charges) assert.ok(ids(residentialProfile.chargeKinds).includes(String(charge.kind)));
});

test("relancer la copie ne crée rien de plus, et ne crée que ce qui manque", () => {
  const first = planOwnerCopy(bundle(), newCopyReport("apply"), counter());
  const existing = new Map<string, string>();
  for (const list of [first.properties, first.spaces, first.parties, first.agreements]) for (const doc of list) existing.set(String(doc.legacyRef), doc._id);
  for (const doc of first.charges) existing.set(String(doc.reference), doc._id);

  const report = newCopyReport("apply");
  const again = planOwnerCopy(bundle({ existing }), report, counter());
  countPlan(report, again);
  assert.equal(again.properties.length + again.spaces.length + again.parties.length + again.agreements.length + again.charges.length, 0);
  assert.deepEqual(report.counts.spaces, { toCreate: 0, existing: 2 });
  assert.deepEqual(report.counts.charges, { toCreate: 0, existing: 1 });

  // Un nouveau logement et une nouvelle facture apparus depuis : seuls eux sont créés, reliés aux fiches déjà copiées.
  const grown = bundle({
    existing,
    properties: [property({ units: [...property().units!, { _id: "u3", unitNumber: "3", bedrooms: 3, rentAmount: 1500, status: "available" }] })],
    invoices: [invoice(), invoice({ _id: "i2", status: "issued", amountPaid: 0, dueDate: "2026-07-05" })],
  });
  const delta = planOwnerCopy(grown, newCopyReport("apply"), counter());
  assert.equal(delta.spaces.length, 1);
  assert.equal(delta.spaces[0].propertyId, first.properties[0]._id);
  assert.equal(delta.charges.length, 1);
  assert.equal(delta.charges[0].status, "pending");
  assert.equal(delta.charges[0].agreementId, first.agreements[0]._id);
});

test("les cas douteux sont signalés, jamais corrigés en silence", () => {
  const report = newCopyReport("dry-run");
  const messy = bundle({
    properties: [
      property({ type: "commercial", approvalStatus: "pending", managerId: "someone-else", units: [{ _id: "u1", unitNumber: "1", bedrooms: 1 }, { _id: "u9", unitNumber: "1", bedrooms: 1 }] }),
    ],
    leases: [
      lease({ status: "pending", terms: { rentAmount: 900, securityDeposit: 900, lateFee: 25, petDeposit: 0 } }),
      lease({ _id: "l2", unitId: "ghost" }),
      lease({ _id: "l3", tenantId: "nobody", unitId: "u9", status: "weird" }),
    ],
    invoices: [invoice({ category: "moving_fee" }), invoice({ _id: "i9", leaseId: "x", propertyId: "x" }), invoice({ _id: "i10", totalAmount: undefined })],
  });
  const plan = planOwnerCopy(messy, report, counter());

  const codes = Object.keys(report.warnings).sort();
  assert.deepEqual(codes, [
    "charge_kind_unmapped",
    "deposit_nonzero",
    "duplicate_unit_code",
    "invoice_missing_amount",
    "invoice_orphan",
    "late_fee_or_pet_deposit_nonzero",
    "lease_missing_tenant",
    "lease_missing_unit",
    "lease_pending_mapped",
    "lease_unknown_status",
    "manager_differs",
    "non_residential_type",
    "property_pending_approval",
  ]);
  assert.equal((planOwnerCopy(bundle({ properties: [property({ approvalStatus: "pending" })] }), newCopyReport("dry-run"), counter()).properties[0].attributes as Record<string, unknown>).legacyApprovalStatus, "pending");
  // Le dépôt est copié fidèlement : la règle légale n'est ni appliquée ni retirée ici (à faire vérifier).
  const deposit = plan.agreements.find((agreement) => agreement.legacyRef === "Lease:l1")!;
  assert.equal(deposit.depositCents, 90000);
  assert.equal(deposit.status, "pending_signature");
  assert.equal(((deposit.terms as Record<string, Record<string, unknown>>).legacy).lateFee, 25);
  // Le bail sans logement n'est pas copié ; la facture orpheline non plus.
  assert.equal(plan.agreements.some((agreement) => agreement.legacyRef === "Lease:l2"), false);
  assert.equal(plan.charges.some((charge) => charge.reference === "legacy:Invoice:i9"), false);
  // Deux logements « 1 » : le second reçoit un suffixe, sans échec d'unicité.
  const codesUsed = plan.spaces.map((space) => space.code);
  assert.equal(new Set(codesUsed).size, codesUsed.length);
  assert.equal(plan.agreements.find((agreement) => agreement.legacyRef === "Lease:l3")!.partyName, "Locataire inconnu");
});

test("le rapport garde 10 exemples au plus et ne contient que des identifiants", () => {
  const report = newCopyReport("dry-run");
  const many = Array.from({ length: 25 }, (_, i) => property({ _id: `p${i}`, type: "office", units: [] }));
  planOwnerCopy(bundle({ properties: many, leases: [], invoices: [] }), report, counter());
  assert.equal(report.warnings.non_residential_type!.count, 25);
  assert.equal(report.warnings.non_residential_type!.examples.length, 10);
  const text = JSON.stringify(report);
  assert.equal(text.includes("Papineau"), false);
  assert.equal(text.includes("example.com"), false);
});

test("la copie remplace l'original dans le portefeuille : une seule ligne, jamais deux", () => {
  const row = (source: "residential" | "sector", key: string, legacyRef: string | null) => ({ source, key, legacyRef });
  const rows = [
    row("residential", "r:1", legacyRefs.property("p1")),
    row("residential", "r:2", legacyRefs.property("p2")),
    row("residential", "r:3", null),
    row("sector", "s:1", legacyRefs.property("p1")),
    row("sector", "s:9", null),
  ];
  assert.deepEqual(hideCopiedLegacy(rows).map((entry) => entry.key), ["r:2", "r:3", "s:1", "s:9"]);
  // Aucune copie visible : rien n'est masqué (la personne ne se retrouve jamais sans rien).
  assert.equal(hideCopiedLegacy(rows.filter((entry) => entry.source === "residential")).length, 3);
  assert.equal(hideCopiedLegacy([]).length, 0);
});
