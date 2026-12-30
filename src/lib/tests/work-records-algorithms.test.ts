import assert from "node:assert/strict";
import test from "node:test";
import {
  hideCopiedLegacy,
  queryPortfolio,
  parsePortfolioFilter,
  residentialDocument,
  residentialInspection,
  residentialMaintenance,
  sectorWorkRow,
  type PortfolioWork,
  type ResidentialLookups,
  type SectorLookups,
} from "@/lib/portfolio/model";
import {
  countPlan,
  legacyRefs,
  mapDocumentStatus,
  mapInspectionStatus,
  mapMaintenancePriority,
  mapMaintenanceStatus,
  newCopyReport,
  planOwnerCopy,
  type LegacyDocument,
  type LegacyInspection,
  type LegacyMaintenance,
  type OwnerBundle,
} from "@/lib/portfolio/copy-model";
import { getSectorProfile } from "@/lib/sectors/profiles";
import { residentialProfile } from "@/lib/sectors/profiles/residential";
import { validateFields } from "@/lib/sectors/validation";

const ORG = "a".repeat(24);
const NOW = new Date("2026-12-28T12:00:00Z");

const residentialLookups: ResidentialLookups = {
  properties: new Map([["p1", { _id: "p1", name: "Triplex Papineau", isMultiUnit: true, units: [{ _id: "u1", unitNumber: "2" }] }]]),
  tenants: new Map([["t1", { _id: "t1", firstName: "Léa", lastName: "Tremblay", email: "lea@example.com" }]]),
};

const request = (overrides: Record<string, unknown> = {}) => ({
  _id: "m1",
  propertyId: "p1",
  unitId: "u1",
  tenantId: "t1",
  title: "Fuite sous l'évier",
  description: "Ça coule",
  category: "Plumbing",
  priority: "emergency",
  status: "assigned",
  scheduledDate: new Date("2027-01-10T00:00:00Z"),
  estimatedCost: 100,
  actualCost: 125.5,
  createdAt: new Date("2026-12-20T00:00:00Z"),
  ...overrides,
});

// --- entretien, inspections et documents d'origine -------------------------------------------

test("une demande d'entretien d'origine devient une ligne commune : état simplifié, priorité, coût en cents, espace et locataire", () => {
  const row = residentialMaintenance(request(), residentialLookups);
  assert.equal(row.source, "residential");
  assert.equal(row.workKind, "maintenance");
  assert.equal(row.title, "Fuite sous l'évier");
  assert.equal(row.category?.fr, "Plomberie");
  assert.equal(row.category?.en, "Plumbing");
  assert.equal(row.propertyName, "Triplex Papineau");
  assert.equal(row.spaceLabel, "2");
  assert.equal(row.partyName, "Léa Tremblay");
  assert.equal(row.priority, "urgent");
  assert.equal(row.costCents, 12550, "le coût réel remplace l'estimation");
  assert.equal(row.status, "open");
  assert.equal(row.statusDetail?.fr, "Assignée");
  assert.equal(row.legacyRef, legacyRefs.maintenance("m1"));
  assert.equal(row.date, "2027-01-10T00:00:00.000Z");
  assert.equal(residentialMaintenance(request({ status: "completed" }), residentialLookups).status, "done");
  assert.equal(residentialMaintenance(request({ status: "cancelled" }), residentialLookups).status, "closed");
  assert.equal(residentialMaintenance(request({ status: "mystère" }), residentialLookups).status, "open", "un état inconnu reste à suivre");
  assert.equal(residentialMaintenance(request({ actualCost: undefined, estimatedCost: undefined }), residentialLookups).costCents, null);
  assert.equal(residentialMaintenance(request({ priority: "medium" }), residentialLookups).priority, "normal");
});

test("une inspection terminée avec un élément à corriger reste à suivre ; annulée, elle est close", () => {
  const base = { _id: "i1", propertyId: "p1", tenantId: "t1", type: "move_in", scheduledDate: new Date("2026-12-01T00:00:00Z"), completedDate: new Date("2026-12-02T00:00:00Z") };
  const clean = residentialInspection({ ...base, status: "completed", items: [{ requiresAttention: false }] }, residentialLookups);
  assert.equal(clean.status, "done");
  assert.equal(clean.category?.fr, "Inspection d'emménagement");
  assert.equal(clean.date, "2026-12-02T00:00:00.000Z");
  const attention = residentialInspection({ ...base, status: "completed", items: [{ requiresAttention: true }, {}] }, residentialLookups);
  assert.equal(attention.status, "open");
  assert.equal(attention.statusDetail?.fr, "À corriger");
  assert.equal(residentialInspection({ ...base, status: "scheduled" }, residentialLookups).statusDetail?.fr, "Planifiée");
  assert.equal(residentialInspection({ ...base, status: "cancelled" }, residentialLookups).status, "closed");
});

test("un document d'origine garde son état d'origine en détail et ne montre jamais de fichier ni de signature", () => {
  const row = residentialDocument({ _id: "d1", name: "Bail signé", type: "lease", status: "signed", propertyId: "p1", unitId: "u1", tenantId: "t1", expiresAt: new Date("2027-06-30T00:00:00Z"), fileUrl: "https://private.example/secret.pdf", signatures: [{ signatureData: "SECRET" }] }, residentialLookups);
  assert.equal(row.status, "done");
  assert.equal(row.statusDetail?.fr, "Signé");
  assert.equal(row.spaceLabel, "2");
  assert.equal(row.partyName, "Léa Tremblay");
  const text = JSON.stringify(row);
  assert.ok(!text.includes("secret.pdf") && !text.includes("SECRET"));
  assert.equal(residentialDocument({ _id: "d2", name: "Vieux", status: "archived" }, residentialLookups).status, "closed");
  assert.equal(residentialDocument({ _id: "d3", name: "Nouveau", status: "active" }, residentialLookups).status, "open");
});

// --- enregistrements du moteur ---------------------------------------------------------------

const profile = getSectorProfile("senior_living")!;
const sectorLookups: SectorLookups = {
  sector: "senior_living",
  organizationId: "org1",
  organizationName: "Entreprise de test",
  profile,
  properties: new Map([["sp1", { _id: "sp1", name: "Villa Ste-Rose" }]]),
  spaces: new Map([["s1", { _id: "s1", code: "201" }]]),
  parties: new Map([["pa1", { _id: "pa1", name: "Jeanne Lavoie" }]]),
};

test("un bon de travail du moteur devient une ligne d'entretien avec le coût et la priorité de ses données", () => {
  const kinds = profile.records.map((definition) => definition.kind);
  assert.ok(kinds.includes("work_order"), "les résidences pour aînés offrent le bon de travail");
  const row = sectorWorkRow(
    { _id: "r1", kind: "work_order", title: "Remplacer la lampe", status: "in_progress", propertyId: "sp1", spaceId: "s1", partyId: "pa1", sortDate: new Date("2027-02-01T00:00:00Z"), data: { priority: "high", costCents: 4500 } },
    sectorLookups,
  )!;
  assert.equal(row.workKind, "maintenance");
  assert.equal(row.source, "sector");
  assert.equal(row.status, "open");
  assert.equal(row.statusDetail?.fr, "En cours");
  assert.equal(row.priority, "high");
  assert.equal(row.costCents, 4500);
  assert.equal(row.spaceLabel, "201");
  assert.equal(row.propertyName, "Villa Ste-Rose");
  assert.equal(row.partyName, "Jeanne Lavoie");
  assert.equal(row.date, "2027-02-01T00:00:00.000Z");
  assert.equal(row.legacyRef, null);
  assert.equal(sectorWorkRow({ _id: "r2", kind: "work_order", title: "x", status: "done", data: {} }, sectorLookups)!.status, "done");
  assert.equal(sectorWorkRow({ _id: "r3", kind: "work_order", title: "x", status: "cancelled", data: {} }, sectorLookups)!.status, "closed");
});

test("les autres genres d'enregistrements ne paraissent pas dans ces vues, ni un genre que le secteur n'offre pas", () => {
  assert.equal(sectorWorkRow({ _id: "r1", kind: "incident_report", title: "x", status: "open", data: {} }, sectorLookups), null);
  assert.equal(sectorWorkRow({ _id: "r2", kind: "meeting", title: "x", status: "open", data: {} }, sectorLookups), null);
  const noWorkOrders = { ...sectorLookups, profile: { ...profile, records: profile.records.filter((definition) => definition.kind !== "work_order") } };
  assert.equal(sectorWorkRow({ _id: "r3", kind: "work_order", title: "x", status: "open", data: {} }, noWorkOrders), null);
});

test("un document et une inspection du moteur gardent leur état d'origine et expriment l'état simplifié", () => {
  const withKinds = { ...sectorLookups, profile: residentialProfile };
  const doc = sectorWorkRow({ _id: "d1", kind: "document", title: "Assurance", status: "expired", data: { documentType: "Assurance" }, sortDate: new Date("2026-01-01T00:00:00Z") }, withKinds)!;
  assert.equal(doc.status, "closed");
  assert.equal(doc.category?.fr, "Assurance");
  const inspection = sectorWorkRow({ _id: "i1", kind: "inspection", title: "Inspection", status: "needs_action", data: { inspectionDate: "2026-12-01" } }, withKinds)!;
  assert.equal(inspection.status, "open");
  assert.equal(inspection.date, "2026-12-01T00:00:00.000Z");
  assert.equal(sectorWorkRow({ _id: "i2", kind: "inspection", title: "Inspection", status: "passed", data: {} }, withKinds)!.status, "done");
  assert.equal(sectorWorkRow({ _id: "i3", kind: "inspection", title: "Inspection", status: "unknown", data: {} }, withKinds)!.status, "open");
});

test("une copie du moteur remplace la ligne d'origine dans la vue, et une ligne sans copie visible reste", () => {
  const original = residentialMaintenance(request(), residentialLookups);
  const copy: PortfolioWork = { ...original, source: "sector", sector: "residential", key: "residential:org:r1", id: "r1" };
  assert.deepEqual(hideCopiedLegacy([original, copy]).map((row) => row.source), ["sector"]);
  assert.deepEqual(hideCopiedLegacy([original]).map((row) => row.source), ["residential"]);
});

test("la recherche, le filtre d'état et le tri des vues d'entretien, d'inspections et de documents", () => {
  const rows = [
    residentialMaintenance(request({ _id: "a", title: "Peinture", status: "completed", scheduledDate: new Date("2026-01-01") }), residentialLookups),
    residentialMaintenance(request({ _id: "b", title: "Fuite", status: "submitted", scheduledDate: new Date("2027-03-01") }), residentialLookups),
    residentialMaintenance(request({ _id: "c", title: "Serrure", status: "submitted", scheduledDate: new Date("2027-01-01") }), residentialLookups),
    residentialMaintenance(request({ _id: "d", title: "Annulée", status: "cancelled" }), residentialLookups),
  ];
  const all = queryPortfolio("maintenance", rows, parsePortfolioFilter(new URLSearchParams()));
  assert.deepEqual(all.items.map((row) => row.id), ["c", "b", "a", "d"], "à suivre (date la plus proche d'abord), puis terminé, puis clos");
  assert.deepEqual(queryPortfolio("maintenance", rows, parsePortfolioFilter(new URLSearchParams("status=open"))).items.map((row) => row.id), ["c", "b"]);
  assert.deepEqual(queryPortfolio("maintenance", rows, parsePortfolioFilter(new URLSearchParams("q=papineau&status=done"))).items.map((row) => row.id), ["a"], "la recherche porte sur l'immeuble");
  assert.equal(queryPortfolio("documents", rows, parsePortfolioFilter(new URLSearchParams("q=léa"))).total, 4, "la recherche porte aussi sur l'occupant, sans tenir compte des accents ni de la casse");
});

// --- copie ------------------------------------------------------------------------------------

const lease = { _id: "l1", propertyId: "p1", unitId: "u1", tenantId: "t1", status: "active", startDate: "2026-01-01", terms: { rentAmount: 1000 } };
const baseBundle = (overrides: Partial<OwnerBundle> = {}): OwnerBundle => ({
  organizationId: ORG,
  existing: new Map(),
  properties: [{ _id: "p1", name: "Triplex Papineau", type: "triplex", ownerId: "o1", managerId: "o1", units: [{ _id: "u1", unitNumber: "2", bedrooms: 1, rentAmount: 1000 }] }],
  leases: [lease],
  tenants: new Map([["t1", { _id: "t1", firstName: "Léa", lastName: "Tremblay", email: "lea@example.com", phone: "514-555-0100" }]]),
  invoices: [],
  now: NOW,
  ...overrides,
});
let counter = 0;
const newId = () => (++counter).toString(16).padStart(24, "0");

const legacyMaintenance = (overrides: Partial<LegacyMaintenance> = {}): LegacyMaintenance => ({ _id: "m1", propertyId: "p1", unitId: "u1", tenantId: "t1", title: "Fuite", description: "Ça coule", priority: "emergency", status: "in_progress", category: "Plumbing", scheduledDate: "2027-01-10", actualCost: 125.5, images: ["https://private.example/photo.jpg"], ...overrides });
const legacyInspection = (overrides: Partial<LegacyInspection> = {}): LegacyInspection => ({ _id: "i1", propertyId: "p1", tenantId: "t1", leaseId: "l1", type: "move_in", status: "completed", completedDate: "2026-12-02", scheduledDate: "2026-12-01", overallCondition: "good", items: [{ requiresAttention: true, photos: ["x"] }, {}], photos: ["a", "b"], tenantSignature: { signature: "SIGNATURE-SECRETE", ipAddress: "203.0.113.9" }, inspectorSignature: { signature: "AUTRE" }, ...overrides });
const legacyDocument = (overrides: Partial<LegacyDocument> = {}): LegacyDocument => ({ _id: "d1", name: "Bail signé", type: "lease", category: "lease", status: "signed", expiresAt: "2027-06-30", leaseId: "l1", tenantId: "t1", ...overrides });

test("les correspondances d'états de l'entretien, des inspections et des documents", () => {
  assert.deepEqual(["submitted", "assigned", "in_progress", "completed", "cancelled"].map((value) => mapMaintenanceStatus(value).status), ["open", "open", "in_progress", "done", "cancelled"]);
  assert.equal(mapMaintenanceStatus("zzz").unknown, true);
  assert.deepEqual(["low", "medium", "high", "emergency", undefined].map(mapMaintenancePriority), ["low", "normal", "high", "urgent", "normal"]);
  assert.equal(mapInspectionStatus({ status: "scheduled" }), "scheduled");
  assert.equal(mapInspectionStatus({ status: "in_progress" }), "scheduled");
  assert.equal(mapInspectionStatus({ status: "completed", items: [{}], overallCondition: "good" }), "passed");
  assert.equal(mapInspectionStatus({ status: "completed", items: [{ requiresAttention: true }] }), "needs_action");
  assert.equal(mapInspectionStatus({ status: "completed", items: [], overallCondition: "poor" }), "needs_action");
  assert.equal(mapInspectionStatus({ status: "cancelled" }), null);
  assert.deepEqual(mapDocumentStatus("active"), { status: "valid", approximated: false });
  assert.deepEqual(mapDocumentStatus("signed"), { status: "valid", approximated: true });
  assert.deepEqual(mapDocumentStatus("expired"), { status: "expired", approximated: false });
  assert.deepEqual(mapDocumentStatus("archived"), { status: "archived", approximated: false });
});

test("la copie crée un enregistrement par demande, inspection et document, reliés à l'immeuble, au logement, au locataire et au bail copiés", () => {
  const report = newCopyReport("dry-run");
  const plan = planOwnerCopy(baseBundle({ maintenance: [legacyMaintenance()], inspections: [legacyInspection()], documents: [legacyDocument()] }), report, newId);
  countPlan(report, plan);
  assert.equal(plan.records.length, 3);
  assert.equal(report.counts.records.toCreate, 3);
  const [work, inspection, document] = plan.records;
  const property = plan.properties[0]._id;
  const space = plan.spaces[0]._id;
  const party = plan.parties[0]._id;
  const agreement = plan.agreements[0]._id;

  assert.equal(work.kind, "work_order");
  assert.equal(work.status, "in_progress");
  assert.equal(work.propertyId, property);
  assert.equal(work.spaceId, space);
  assert.equal(work.partyId, party);
  assert.equal(work.legacyRef, "MaintenanceRequest:m1");
  const workData = work.data as Record<string, unknown>;
  assert.equal(workData.priority, "urgent");
  assert.equal(workData.costCents, 12550);
  assert.equal(workData.dueDate, "2027-01-10");

  assert.equal(inspection.kind, "inspection");
  assert.equal(inspection.status, "needs_action");
  assert.equal(inspection.spaceId, space);
  assert.equal(inspection.agreementId, agreement);
  assert.equal(inspection.legacyRef, "Inspection:i1");
  assert.equal((inspection.data as Record<string, unknown>).inspectionDate, "2026-12-02");

  assert.equal(document.kind, "document");
  assert.equal(document.status, "valid");
  assert.equal(document.propertyId, property, "le document d'un bail prend l'immeuble du bail");
  assert.equal(document.agreementId, agreement);
  assert.equal(document.partyId, party);
  assert.equal(document.legacyRef, "Document:d1");
  assert.equal((document.data as Record<string, unknown>).documentType, "lease");
  assert.equal((document.data as Record<string, unknown>).expiryDate, "2027-06-30");
});

test("la copie n'emporte ni fichier, ni photo, ni signature, ni adresse IP, ni téléphone", () => {
  const report = newCopyReport("dry-run");
  const plan = planOwnerCopy(baseBundle({ maintenance: [legacyMaintenance()], inspections: [legacyInspection()], documents: [{ ...legacyDocument(), fileUrl: "https://private.example/bail.pdf" } as LegacyDocument] }), report, newId);
  const text = JSON.stringify(plan.records);
  for (const secret of ["private.example", "SIGNATURE-SECRETE", "AUTRE", "203.0.113.9", "514-555-0100"]) assert.ok(!text.includes(secret), `${secret} ne doit pas être copié`);
  const legacy = (plan.records[1].data as { legacy: Record<string, unknown> }).legacy;
  assert.equal(legacy.signedByTenant, true, "seul le fait qu'il y a eu signature est gardé");
  assert.equal(legacy.photos, 2);
  assert.equal(((plan.records[2].data as { legacy: Record<string, unknown> }).legacy).fileInOriginalScreens, true);
});

test("les données copiées respectent les champs du profil résidentiel (même validation que l'écran du moteur)", () => {
  const report = newCopyReport("dry-run");
  const plan = planOwnerCopy(baseBundle({ maintenance: [legacyMaintenance()], inspections: [legacyInspection()], documents: [legacyDocument()] }), report, newId);
  for (const record of plan.records) {
    const definition = residentialProfile.records.find((candidate) => candidate.kind === record.kind)!;
    assert.ok(definition, `le profil résidentiel connaît ${String(record.kind)}`);
    assert.ok(definition.statuses.some((option) => option.id === record.status), `${String(record.kind)} : l'état ${String(record.status)} existe dans le profil`);
    const { legacy: _legacy, ...data } = record.data as Record<string, unknown>;
    void _legacy;
    const checked = validateFields(definition.fields, data);
    assert.equal(checked.ok, true, `${String(record.kind)} : ${checked.ok ? "" : JSON.stringify(checked.errors)}`);
  }
});

test("la copie signale ce qu'elle n'emporte pas et laisse de côté une inspection annulée ou orpheline", () => {
  const report = newCopyReport("dry-run");
  const plan = planOwnerCopy(
    baseBundle({
      maintenance: [legacyMaintenance(), legacyMaintenance({ _id: "m2", propertyId: "inconnue" }), legacyMaintenance({ _id: "m3", status: "mystère", images: [] })],
      inspections: [legacyInspection({ _id: "i2", status: "cancelled" }), legacyInspection({ _id: "i3", propertyId: "inconnue" })],
      documents: [legacyDocument({ _id: "d2", leaseId: undefined, propertyId: undefined }), legacyDocument({ _id: "d3", status: "draft" })],
    }),
    report,
    newId,
  );
  assert.deepEqual(plan.records.map((record) => record.legacyRef), ["MaintenanceRequest:m1", "MaintenanceRequest:m3", "Document:d3"]);
  const codes = Object.keys(report.warnings);
  for (const code of ["maintenance_orphan", "maintenance_unknown_status", "maintenance_images_not_copied", "inspection_cancelled_not_copied", "inspection_orphan", "document_orphan", "document_status_approximated", "document_file_not_copied"]) {
    assert.ok(codes.includes(code), `avertissement ${code}`);
  }
  assert.ok(!JSON.stringify(report).includes("Léa"), "le rapport ne contient aucun nom");
});

test("relancer la copie ne recrée rien de ce qui existe déjà", () => {
  const first = planOwnerCopy(baseBundle({ maintenance: [legacyMaintenance()], inspections: [legacyInspection()], documents: [legacyDocument()] }), newCopyReport("apply"), newId);
  const existing = new Map<string, string>();
  for (const bucket of [first.properties, first.spaces, first.parties, first.agreements, first.records]) for (const doc of bucket) existing.set(String(doc.legacyRef), doc._id);
  const report = newCopyReport("apply");
  const second = planOwnerCopy(baseBundle({ existing, maintenance: [legacyMaintenance()], inspections: [legacyInspection()], documents: [legacyDocument()] }), report, newId);
  countPlan(report, second);
  assert.equal(second.records.length, 0);
  assert.equal(report.counts.records.existing, 3);
  assert.equal(report.counts.records.toCreate, 0);
});
