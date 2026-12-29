/**
 * Copie du résidentiel d'origine vers le moteur des secteurs : règles de correspondance (fonctions pures, testées).
 * Aucune lecture ni écriture en base ici : voir `copy-server.ts` (exécution) et `src/scripts/copy-residential-to-engine.ts` (outil).
 *
 * Principes :
 *  - on ne supprime ni ne modifie jamais rien dans les données d'origine ;
 *  - chaque fiche copiée garde la trace de son origine (`legacyRef`, ou `reference` pour les frais) : relancer l'outil ne crée aucun doublon ;
 *  - ce qui n'a pas d'équivalent exact est conservé tel quel (`attributes.legacy…`, `terms.legacy`) et signalé dans le rapport ;
 *  - aucune règle légale n'est appliquée ni corrigée : les dépôts, frais de retard, etc. sont copiés fidèlement et signalés.
 */
import { randomBytes } from "node:crypto";
import { legacyRefs, toCents } from "./model";

export { legacyRefs };

type Doc = Record<string, unknown>;

export const COPY_ACTOR = "system:copy-residential";
export const COPY_SECTOR = "residential" as const;

// ---------------------------------------------------------------------------------------------
// Rapport

export const COPY_WARNING_CODES = [
  "owner_not_found",
  "owner_is_admin",
  "owner_inactive",
  "non_residential_type",
  "unmapped_property_type",
  "manager_differs",
  "property_pending_approval",
  "lease_missing_tenant",
  "lease_missing_unit",
  "lease_unknown_status",
  "lease_pending_mapped",
  "deposit_nonzero",
  "late_fee_or_pet_deposit_nonzero",
  "duplicate_unit_code",
  "charge_kind_unmapped",
  "invoice_missing_amount",
  "invoice_orphan",
  "maintenance_orphan",
  "maintenance_unknown_status",
  "maintenance_images_not_copied",
  "inspection_orphan",
  "inspection_cancelled_not_copied",
  "inspection_details_not_copied",
  "document_orphan",
  "document_status_approximated",
  "document_file_not_copied",
] as const;
export type CopyWarningCode = (typeof COPY_WARNING_CODES)[number];

export const COPY_ENTITIES = ["organizations", "properties", "spaces", "parties", "agreements", "charges", "records"] as const;
export type CopyEntity = (typeof COPY_ENTITIES)[number];

export type CopyReport = {
  mode: "dry-run" | "apply";
  owners: number;
  counts: Record<CopyEntity, { toCreate: number; existing: number }>;
  warnings: Partial<Record<CopyWarningCode, { count: number; examples: string[] }>>;
};

export function newCopyReport(mode: CopyReport["mode"]): CopyReport {
  return {
    mode,
    owners: 0,
    counts: Object.fromEntries(COPY_ENTITIES.map((entity) => [entity, { toCreate: 0, existing: 0 }])) as CopyReport["counts"],
    warnings: {},
  };
}

/** Garde au plus 10 exemples par code : le rapport reste lisible même avec des milliers de cas. Les exemples sont des identifiants, jamais des noms ni des courriels. */
export function warn(report: CopyReport, code: CopyWarningCode, ref: string) {
  const entry = (report.warnings[code] ??= { count: 0, examples: [] });
  entry.count += 1;
  if (entry.examples.length < 10) entry.examples.push(ref);
}

// ---------------------------------------------------------------------------------------------
// Correspondances

const BUILDING_TYPES: Record<string, string> = {
  house: "house",
  duplex: "duplex",
  triplex: "triplex",
  plex: "plex",
  multi_unit: "multi_unit",
  condo: "condo",
  townhouse: "townhouse",
  apartment: "multi_unit",
};
const NON_RESIDENTIAL_TYPES = new Set(["commercial", "office", "retail"]);

export function mapBuildingType(type: unknown): { buildingType?: string; nonResidential: boolean; unmapped: boolean } {
  const key = typeof type === "string" ? type.trim().toLowerCase() : "";
  if (BUILDING_TYPES[key]) return { buildingType: BUILDING_TYPES[key], nonResidential: false, unmapped: false };
  if (NON_RESIDENTIAL_TYPES.has(key)) return { nonResidential: true, unmapped: false };
  return { nonResidential: false, unmapped: key !== "" };
}

/**
 * Type de logement. La convention québécoise (3 ½ = une chambre à coucher) est une approximation : le nombre de chambres
 * est conservé à part (`attributes.bedrooms`) et le type reste modifiable dans le moteur.
 */
export function mapSpaceType(unit: { unitType?: unknown; bedrooms?: unknown }): string {
  const type = typeof unit.unitType === "string" ? unit.unitType.trim().toLowerCase() : "";
  if (type === "room") return "room";
  if (type === "house") return "whole_house";
  const bedrooms = Number(unit.bedrooms ?? 0);
  if (type === "studio" || !Number.isFinite(bedrooms) || bedrooms <= 0) return "studio";
  if (bedrooms === 1) return "three_and_half";
  if (bedrooms === 2) return "four_and_half";
  if (bedrooms === 3) return "five_and_half";
  return "six_and_half_plus";
}

const LEASE_STATUSES = new Set(["draft", "pending_signature", "active", "expired", "terminated", "renewed"]);

export function mapLeaseStatus(status: unknown): { status: string; pendingMapped: boolean; unknown: boolean } {
  const value = typeof status === "string" ? status.trim().toLowerCase() : "";
  if (value === "pending") return { status: "pending_signature", pendingMapped: true, unknown: false };
  if (LEASE_STATUSES.has(value)) return { status: value, pendingMapped: false, unknown: false };
  return { status: "draft", pendingMapped: false, unknown: true };
}

const CHARGE_KINDS: Record<string, string> = {
  rent: "rent",
  parking_fee: "parking_fee",
  storage_fee: "storage_fee",
  electricity: "utility",
  water_sewer: "utility",
  gas: "utility",
  utility: "utility",
  repair: "repair",
  cleaning: "cleaning",
};

export function mapChargeKind(category: unknown): { kind: string; unmapped: boolean } {
  const key = typeof category === "string" ? category.trim().toLowerCase() : "";
  if (CHARGE_KINDS[key]) return { kind: CHARGE_KINDS[key], unmapped: false };
  return { kind: "other", unmapped: key !== "" && key !== "other" };
}

/** Statut d'un frais : payé (ou soldé), annulé, sinon à recevoir (« en retard » se déduit de l'échéance, comme dans le moteur). */
export function mapChargeStatus(invoice: { status?: unknown; totalAmount?: unknown; amountPaid?: unknown }): "pending" | "paid" | "void" {
  const status = typeof invoice.status === "string" ? invoice.status.toLowerCase() : "";
  if (status === "cancelled") return "void";
  const total = toCents(invoice.totalAmount);
  const paid = toCents(invoice.amountPaid);
  if (status === "paid" || (total > 0 && paid >= total)) return "paid";
  return "pending";
}

/** Statut d'un espace : maintenance et indisponible sont repris tels quels ; sinon il se déduit des baux actifs. */
export function deriveSpaceStatus(legacyStatus: unknown, leases: Array<{ status: string; start: Date; end: Date | null }>, now: Date): string {
  const value = typeof legacyStatus === "string" ? legacyStatus.toLowerCase() : "";
  if (value === "maintenance") return "maintenance";
  if (value === "unavailable") return "offline";
  const active = leases.filter((lease) => lease.status === "active");
  if (active.some((lease) => lease.start <= now && (!lease.end || lease.end >= now))) return "occupied";
  if (active.some((lease) => lease.start > now)) return "reserved";
  return "vacant";
}

const COUNTRY_NAMES: Record<string, string> = { canada: "CA", "états-unis": "US", "etats-unis": "US", "united states": "US", usa: "US" };

export function mapCountry(country: unknown): string {
  const raw = typeof country === "string" ? country.trim() : "";
  if (/^[A-Za-z]{2}$/.test(raw)) return raw.toUpperCase();
  return COUNTRY_NAMES[raw.toLowerCase()] ?? "CA";
}

// ---------------------------------------------------------------------------------------------
// Entrées (formes minimales des enregistrements d'origine)

export type LegacyUnit = { _id: unknown; unitNumber?: unknown; unitType?: unknown; floor?: unknown; bedrooms?: unknown; bathrooms?: unknown; squareFootage?: unknown; rentAmount?: unknown; status?: unknown };
export type LegacyProperty = { _id: unknown; approvalStatus?: unknown; name?: unknown; type?: unknown; address?: Doc | null; yearBuilt?: unknown; units?: LegacyUnit[]; ownerId: unknown; managerId?: unknown; status?: unknown };
export type LegacyLease = { _id: unknown; propertyId: unknown; unitId: unknown; tenantId: unknown; startDate?: unknown; endDate?: unknown; status?: unknown; leaseNumber?: unknown; terms?: Doc | null };
export type LegacyTenant = { _id: unknown; firstName?: unknown; lastName?: unknown; name?: unknown; email?: unknown; phone?: unknown };
export type LegacyInvoice = { _id: unknown; leaseId?: unknown; propertyId?: unknown; unitId?: unknown; tenantId?: unknown; category?: unknown; invoiceNumber?: unknown; issueDate?: unknown; dueDate?: unknown; status?: unknown; totalAmount?: unknown; amountPaid?: unknown; lastPaymentDate?: unknown; notes?: unknown };

export type LegacyMaintenance = { _id: unknown; propertyId: unknown; unitId?: unknown; tenantId?: unknown; title?: unknown; description?: unknown; priority?: unknown; status?: unknown; category?: unknown; scheduledDate?: unknown; completedDate?: unknown; estimatedCost?: unknown; actualCost?: unknown; images?: unknown; createdAt?: unknown };
export type LegacyInspection = { _id: unknown; propertyId: unknown; tenantId?: unknown; leaseId?: unknown; type?: unknown; status?: unknown; scheduledDate?: unknown; completedDate?: unknown; overallCondition?: unknown; items?: Array<Doc> | null; photos?: unknown; tenantSignature?: unknown; inspectorSignature?: unknown; createdAt?: unknown };
export type LegacyDocument = { _id: unknown; name?: unknown; type?: unknown; category?: unknown; status?: unknown; expiresAt?: unknown; propertyId?: unknown; leaseId?: unknown; tenantId?: unknown; createdAt?: unknown };

export type OwnerBundle = {
  organizationId: string;
  /** Ensemble des références déjà copiées → identifiant de la fiche du moteur. */
  existing: Map<string, string>;
  properties: LegacyProperty[];
  leases: LegacyLease[];
  tenants: Map<string, LegacyTenant>;
  invoices: LegacyInvoice[];
  /** Entretien, inspections et documents (étape 5) : absents des anciens appels, donc facultatifs. */
  maintenance?: LegacyMaintenance[];
  inspections?: LegacyInspection[];
  documents?: LegacyDocument[];
  now: Date;
};

export type PlannedDoc = Doc & { _id: string };
export type OwnerPlan = {
  properties: PlannedDoc[];
  spaces: PlannedDoc[];
  parties: PlannedDoc[];
  agreements: PlannedDoc[];
  charges: PlannedDoc[];
  records: PlannedDoc[];
  existing: Record<"properties" | "spaces" | "parties" | "agreements" | "charges" | "records", number>;
};

/** Identifiant hexadécimal de 24 caractères : une valeur valide pour un ObjectId, sans dépendre de la base. */
export const newHexId = () => randomBytes(12).toString("hex");

const text = (value: unknown, max: number): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
};
const date = (value: unknown): Date | null => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
};
const num = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

export function personName(person: LegacyTenant): string {
  const full = [person.firstName, person.lastName].map((part) => (typeof part === "string" ? part.trim() : "")).filter(Boolean).join(" ");
  return (full || (typeof person.name === "string" ? person.name.trim() : "") || (typeof person.email === "string" ? person.email.split("@")[0] : "") || "Locataire").slice(0, 160);
}

/**
 * Construit tout ce qu'il faut créer pour les propriétés d'un propriétaire. Ne touche à rien : retourne des documents
 * prêts à insérer et alimente le rapport. Ce qui existe déjà (clé dans `existing`) n'est jamais recréé.
 */
export function planOwnerCopy(bundle: OwnerBundle, report: CopyReport, newId: () => string = newHexId): OwnerPlan {
  const plan: OwnerPlan = { properties: [], spaces: [], parties: [], agreements: [], charges: [], records: [], existing: { properties: 0, spaces: 0, parties: 0, agreements: 0, charges: 0, records: 0 } };
  const { organizationId, existing, now } = bundle;
  const idFor = (ref: string, bucket: Exclude<keyof OwnerPlan, "existing">): { id: string; isNew: boolean } => {
    const found = existing.get(ref);
    if (found) {
      plan.existing[bucket] += 1;
      return { id: found, isNew: false };
    }
    return { id: newId(), isNew: true };
  };
  const base = { organizationId, sector: COPY_SECTOR, createdBy: COPY_ACTOR };

  const leasesByUnit = new Map<string, LegacyLease[]>();
  for (const lease of bundle.leases) {
    const key = `${String(lease.propertyId)}:${String(lease.unitId)}`;
    leasesByUnit.set(key, [...(leasesByUnit.get(key) ?? []), lease]);
  }

  const spaceIdByUnit = new Map<string, string>();
  const propertyIdByLegacy = new Map<string, string>();
  const partyIdByTenant = new Map<string, string>();
  const agreementIdByLease = new Map<string, string>();

  for (const property of bundle.properties) {
    const pRef = legacyRefs.property(property._id);
    const mapped = mapBuildingType(property.type);
    if (mapped.nonResidential) warn(report, "non_residential_type", pRef);
    if (mapped.unmapped) warn(report, "unmapped_property_type", pRef);
    if (property.managerId && String(property.managerId) !== String(property.ownerId)) warn(report, "manager_differs", pRef);
    // Le moteur n'a pas d'approbation par l'administrateur Bendo (propre à la vitrine publique, éteinte) : on garde l'état d'origine à part.
    const approval = typeof property.approvalStatus === "string" ? property.approvalStatus : null;
    if (approval && approval !== "approved") warn(report, "property_pending_approval", pRef);

    const p = idFor(pRef, "properties");
    propertyIdByLegacy.set(String(property._id), p.id);
    if (p.isNew) {
      const address = property.address ?? {};
      plan.properties.push({
        _id: p.id,
        ...base,
        name: text(property.name, 160) ?? "Propriété",
        address: {
          street: text(address.street, 200),
          city: text(address.city, 100),
          province: text(address.state, 100),
          postalCode: text(address.zipCode, 20),
          country: mapCountry(address.country),
        },
        attributes: {
          ...(mapped.buildingType ? { buildingType: mapped.buildingType } : {}),
          ...(num(property.yearBuilt) ? { yearBuilt: num(property.yearBuilt) } : {}),
          legacyPropertyType: typeof property.type === "string" ? property.type : null,
          ...(approval ? { legacyApprovalStatus: approval } : {}),
        },
        status: property.status === "unavailable" ? "archived" : "active",
        legacyRef: pRef,
      });
    }

    const usedCodes = new Set<string>();
    for (const unit of property.units ?? []) {
      const uRef = legacyRefs.unit(property._id, unit._id);
      let code = text(unit.unitNumber, 40) ?? "1";
      if (usedCodes.has(code)) {
        warn(report, "duplicate_unit_code", uRef);
        let n = 2;
        while (usedCodes.has(`${code.slice(0, 36)}-${n}`)) n += 1;
        code = `${code.slice(0, 36)}-${n}`;
      }
      usedCodes.add(code);
      const s = idFor(uRef, "spaces");
      spaceIdByUnit.set(`${String(property._id)}:${String(unit._id)}`, s.id);
      if (s.isNew) {
        const unitLeases = (leasesByUnit.get(`${String(property._id)}:${String(unit._id)}`) ?? []).map((lease) => ({
          status: mapLeaseStatus(lease.status).status,
          start: date(lease.startDate) ?? now,
          end: date(lease.endDate),
        }));
        plan.spaces.push({
          _id: s.id,
          ...base,
          propertyId: p.id,
          code,
          spaceType: mapSpaceType(unit),
          areaSqft: num(unit.squareFootage),
          capacity: 1,
          listRateCents: toCents(unit.rentAmount),
          ratePeriod: "month",
          status: deriveSpaceStatus(unit.status, unitLeases, now),
          attributes: {
            ...(num(unit.bedrooms) !== undefined ? { bedrooms: num(unit.bedrooms) } : {}),
            ...(num(unit.bathrooms) !== undefined ? { bathrooms: num(unit.bathrooms) } : {}),
            ...(unit.floor !== undefined && unit.floor !== null ? { floor: String(unit.floor).slice(0, 20) } : {}),
            legacyUnitType: typeof unit.unitType === "string" ? unit.unitType : null,
          },
          legacyRef: uRef,
        });
      }
    }
  }

  const tenantIds = new Set(bundle.leases.map((lease) => String(lease.tenantId)));
  for (const tenantId of tenantIds) {
    const tRef = legacyRefs.tenant(tenantId);
    const tenant = bundle.tenants.get(tenantId);
    if (!tenant) continue;
    const t = idFor(tRef, "parties");
    partyIdByTenant.set(tenantId, t.id);
    // Ancien locataire : tous ses baux sont terminés. Un bail en préparation ou à signer ne fait pas de lui un ancien locataire.
    const statuses = bundle.leases.filter((lease) => String(lease.tenantId) === tenantId).map((lease) => mapLeaseStatus(lease.status).status);
    const former = statuses.length > 0 && statuses.every((status) => status === "expired" || status === "terminated" || status === "renewed");
    if (t.isNew) {
      plan.parties.push({
        _id: t.id,
        ...base,
        kind: "tenant",
        name: personName(tenant),
        email: text(tenant.email, 254)?.toLowerCase(),
        phone: text(tenant.phone, 40),
        status: former ? "archived" : "active",
        attributes: {},
        // Le compte de connexion du locataire est conservé : étape suivante, le portail du locataire s'y rattache.
        userId: String(tenantId),
        legacyRef: tRef,
      });
    }
  }

  for (const lease of bundle.leases) {
    const lRef = legacyRefs.lease(lease._id);
    const spaceId = spaceIdByUnit.get(`${String(lease.propertyId)}:${String(lease.unitId)}`);
    const propertyId = propertyIdByLegacy.get(String(lease.propertyId));
    if (!spaceId || !propertyId) {
      warn(report, "lease_missing_unit", lRef);
      continue;
    }
    const tenant = bundle.tenants.get(String(lease.tenantId));
    if (!tenant) warn(report, "lease_missing_tenant", lRef);
    const status = mapLeaseStatus(lease.status);
    if (status.pendingMapped) warn(report, "lease_pending_mapped", lRef);
    if (status.unknown) warn(report, "lease_unknown_status", lRef);
    const terms = (lease.terms ?? {}) as Doc;
    if ((num(terms.securityDeposit) ?? 0) > 0) warn(report, "deposit_nonzero", lRef);
    if ((num(terms.lateFee) ?? 0) > 0 || (num(terms.petDeposit) ?? 0) > 0) warn(report, "late_fee_or_pet_deposit_nonzero", lRef);
    const a = idFor(lRef, "agreements");
    agreementIdByLease.set(String(lease._id), a.id);
    if (!a.isNew) continue;
    const start = date(lease.startDate) ?? now;
    const paymentConfig = (terms.paymentConfig ?? {}) as Doc;
    const dueDay = num(paymentConfig.rentDueDay);
    plan.agreements.push({
      _id: a.id,
      ...base,
      propertyId,
      spaceId,
      ...(partyIdByTenant.get(String(lease.tenantId)) ? { partyId: partyIdByTenant.get(String(lease.tenantId)) } : {}),
      partyName: tenant ? personName(tenant) : "Locataire inconnu",
      agreementType: "lease",
      status: status.status,
      startDate: start,
      ...(date(lease.endDate) ? { endDate: date(lease.endDate) } : {}),
      rateCents: toCents(terms.rentAmount),
      ratePeriod: "month",
      // Fidèle aux données d'origine : le dépôt est copié tel quel (et signalé), jamais supprimé ni « corrigé ».
      depositCents: toCents(terms.securityDeposit),
      terms: {
        ...(dueDay && dueDay >= 1 && dueDay <= 31 ? { paymentDay: dueDay } : {}),
        legacy: {
          leaseNumber: typeof lease.leaseNumber === "string" ? lease.leaseNumber : null,
          lateFee: num(terms.lateFee) ?? null,
          petDeposit: num(terms.petDeposit) ?? null,
          utilities: Array.isArray(terms.utilities) ? terms.utilities : [],
        },
      },
      legacyRef: lRef,
    });
  }

  for (const invoice of bundle.invoices) {
    const iRef = legacyRefs.invoice(invoice._id);
    const total = toCents(invoice.totalAmount);
    if (invoice.totalAmount === undefined || invoice.totalAmount === null) warn(report, "invoice_missing_amount", iRef);
    const propertyId = invoice.propertyId ? propertyIdByLegacy.get(String(invoice.propertyId)) : undefined;
    const agreementId = invoice.leaseId ? agreementIdByLease.get(String(invoice.leaseId)) : undefined;
    if (!propertyId && !agreementId) {
      warn(report, "invoice_orphan", iRef);
      continue;
    }
    const kind = mapChargeKind(invoice.category);
    if (kind.unmapped) warn(report, "charge_kind_unmapped", `${iRef}#${String(invoice.category)}`);
    const c = idFor(iRef, "charges");
    if (!c.isNew) continue;
    const status = mapChargeStatus(invoice);
    const paid = Math.min(Math.max(toCents(invoice.amountPaid), 0), Math.max(total, 0));
    const number = text(invoice.invoiceNumber, 60);
    const label = kind.unmapped && typeof invoice.category === "string" ? `${invoice.category.replace(/_/g, " ")} ` : "";
    plan.charges.push({
      _id: c.id,
      ...base,
      ...(propertyId ? { propertyId } : {}),
      ...(invoice.unitId && spaceIdByUnit.get(`${String(invoice.propertyId)}:${String(invoice.unitId)}`) ? { spaceId: spaceIdByUnit.get(`${String(invoice.propertyId)}:${String(invoice.unitId)}`) } : {}),
      ...(agreementId ? { agreementId } : {}),
      ...(invoice.tenantId && partyIdByTenant.get(String(invoice.tenantId)) ? { partyId: partyIdByTenant.get(String(invoice.tenantId)) } : {}),
      kind: kind.kind,
      description: `${label}${number ? `Facture ${number}` : "Facture d'origine"}`.slice(0, 300),
      amountCents: total,
      paidCents: status === "paid" ? Math.max(paid, total) : paid,
      dueDate: date(invoice.dueDate) ?? date(invoice.issueDate) ?? now,
      status,
      ...(status === "paid" ? { paidAt: date(invoice.lastPaymentDate) ?? date(invoice.dueDate) ?? now } : {}),
      reference: iRef,
    });
  }

  planRecords(bundle, report, plan, { idFor, base, propertyIdByLegacy, spaceIdByUnit, partyIdByTenant, agreementIdByLease });
  return plan;
}

// ---------------------------------------------------------------------------------------------
// Étape 5 : entretien, inspections et documents → enregistrements du moteur
//
// On ne copie que ce qui a un sens dans les enregistrements du moteur : titre, état, dates, liens vers l'immeuble, le
// logement, le locataire et le bail copiés. Jamais de fichier, de photo, de signature, de téléphone ni d'adresse IP :
// ces éléments restent dans les écrans d'origine (et le rapport le dit).

export function mapMaintenanceStatus(value: unknown): { status: "open" | "in_progress" | "done" | "cancelled"; unknown: boolean } {
  switch (value) {
    case "submitted":
    case "assigned":
      return { status: "open", unknown: false };
    case "in_progress":
      return { status: "in_progress", unknown: false };
    case "completed":
      return { status: "done", unknown: false };
    case "cancelled":
      return { status: "cancelled", unknown: false };
    default:
      return { status: "open", unknown: true };
  }
}

export function mapMaintenancePriority(value: unknown): "low" | "normal" | "high" | "urgent" {
  switch (value) {
    case "low":
      return "low";
    case "high":
      return "high";
    case "emergency":
      return "urgent";
    default:
      return "normal"; // « medium » et toute valeur inconnue
  }
}

/** Statut d'une inspection copiée ; null pour une inspection annulée (le moteur n'a pas d'état équivalent : elle reste dans les écrans d'origine). */
export function mapInspectionStatus(inspection: Pick<LegacyInspection, "status" | "overallCondition" | "items">): "scheduled" | "passed" | "needs_action" | null {
  if (inspection.status === "cancelled") return null;
  if (inspection.status !== "completed") return "scheduled";
  const attention = (inspection.items ?? []).some((item) => item.requiresAttention === true);
  return attention || inspection.overallCondition === "poor" ? "needs_action" : "passed";
}

export function mapDocumentStatus(value: unknown): { status: "valid" | "expired" | "archived"; approximated: boolean } {
  if (value === "expired") return { status: "expired", approximated: false };
  if (value === "archived") return { status: "archived", approximated: false };
  return { status: "valid", approximated: value !== "active" };
}

const INSPECTION_TITLES: Record<string, string> = {
  move_in: "Inspection d'emménagement",
  move_out: "Inspection de déménagement",
  routine: "Inspection de routine",
  maintenance: "Inspection d'entretien",
};

const dateOnly = (value: unknown): string | undefined => {
  const parsed = date(value);
  return parsed ? parsed.toISOString().slice(0, 10) : undefined;
};

type RecordContext = {
  idFor: (ref: string, bucket: Exclude<keyof OwnerPlan, "existing">) => { id: string; isNew: boolean };
  base: { organizationId: string; sector: typeof COPY_SECTOR; createdBy: string };
  propertyIdByLegacy: Map<string, string>;
  spaceIdByUnit: Map<string, string>;
  partyIdByTenant: Map<string, string>;
  agreementIdByLease: Map<string, string>;
};

function planRecords(bundle: OwnerBundle, report: CopyReport, plan: OwnerPlan, context: RecordContext) {
  const { idFor, base, propertyIdByLegacy, spaceIdByUnit, partyIdByTenant, agreementIdByLease } = context;
  const leaseById = new Map(bundle.leases.map((lease) => [String(lease._id), lease]));

  for (const request of bundle.maintenance ?? []) {
    const ref = legacyRefs.maintenance(request._id);
    const propertyId = propertyIdByLegacy.get(String(request.propertyId));
    if (!propertyId) {
      warn(report, "maintenance_orphan", ref);
      continue;
    }
    const status = mapMaintenanceStatus(request.status);
    if (status.unknown) warn(report, "maintenance_unknown_status", ref);
    if (Array.isArray(request.images) && request.images.length > 0) warn(report, "maintenance_images_not_copied", ref);
    const r = idFor(ref, "records");
    if (!r.isNew) continue;
    const cost = request.actualCost ?? request.estimatedCost;
    const due = dateOnly(request.scheduledDate);
    const spaceId = request.unitId ? spaceIdByUnit.get(`${String(request.propertyId)}:${String(request.unitId)}`) : undefined;
    const partyId = request.tenantId ? partyIdByTenant.get(String(request.tenantId)) : undefined;
    plan.records.push({
      _id: r.id,
      ...base,
      kind: "work_order",
      propertyId,
      ...(spaceId ? { spaceId } : {}),
      ...(partyId ? { partyId } : {}),
      title: text(request.title, 200) ?? "Demande d'entretien",
      status: status.status,
      data: {
        ...(text(request.description, 2000) ? { description: text(request.description, 2000) } : {}),
        priority: mapMaintenancePriority(request.priority),
        ...(due ? { dueDate: due } : {}),
        ...(cost !== undefined && cost !== null ? { costCents: toCents(cost) } : {}),
        legacy: {
          category: typeof request.category === "string" ? request.category : null,
          status: typeof request.status === "string" ? request.status : null,
          completedDate: dateOnly(request.completedDate) ?? null,
        },
      },
      ...(due ? { sortDate: date(request.scheduledDate) } : date(request.createdAt) ? { sortDate: date(request.createdAt) } : {}),
      legacyRef: ref,
    });
  }

  for (const inspection of bundle.inspections ?? []) {
    const ref = legacyRefs.inspection(inspection._id);
    const propertyId = propertyIdByLegacy.get(String(inspection.propertyId));
    if (!propertyId) {
      warn(report, "inspection_orphan", ref);
      continue;
    }
    const status = mapInspectionStatus(inspection);
    if (status === null) {
      warn(report, "inspection_cancelled_not_copied", ref);
      continue;
    }
    warn(report, "inspection_details_not_copied", ref);
    const r = idFor(ref, "records");
    if (!r.isNew) continue;
    const lease = inspection.leaseId ? leaseById.get(String(inspection.leaseId)) : undefined;
    const spaceId = lease ? spaceIdByUnit.get(`${String(lease.propertyId)}:${String(lease.unitId)}`) : undefined;
    const agreementId = inspection.leaseId ? agreementIdByLease.get(String(inspection.leaseId)) : undefined;
    const partyId = inspection.tenantId ? partyIdByTenant.get(String(inspection.tenantId)) : undefined;
    const items = inspection.items ?? [];
    const attention = items.filter((item) => item.requiresAttention === true).length;
    const when = dateOnly(inspection.completedDate) ?? dateOnly(inspection.scheduledDate) ?? dateOnly(bundle.now) ?? "";
    const typeTitle = INSPECTION_TITLES[String(inspection.type)] ?? "Inspection";
    plan.records.push({
      _id: r.id,
      ...base,
      kind: "inspection",
      propertyId,
      ...(spaceId ? { spaceId } : {}),
      ...(agreementId ? { agreementId } : {}),
      ...(partyId ? { partyId } : {}),
      title: `${typeTitle} ${when}`.trim().slice(0, 200),
      status,
      data: {
        inspectionDate: when,
        notes: `${items.length} élément(s) inspecté(s), ${attention} à corriger. Le détail, les photos et les signatures restent dans les écrans d'origine.`,
        legacy: {
          type: typeof inspection.type === "string" ? inspection.type : null,
          status: typeof inspection.status === "string" ? inspection.status : null,
          overallCondition: typeof inspection.overallCondition === "string" ? inspection.overallCondition : null,
          items: items.length,
          itemsNeedingAttention: attention,
          photos: Array.isArray(inspection.photos) ? inspection.photos.length : 0,
          signedByTenant: Boolean(inspection.tenantSignature),
          signedByInspector: Boolean(inspection.inspectorSignature),
        },
      },
      sortDate: date(inspection.completedDate) ?? date(inspection.scheduledDate) ?? bundle.now,
      legacyRef: ref,
    });
  }

  for (const document of bundle.documents ?? []) {
    const ref = legacyRefs.document(document._id);
    const lease = document.leaseId ? leaseById.get(String(document.leaseId)) : undefined;
    const legacyPropertyId = document.propertyId ?? lease?.propertyId;
    const propertyId = legacyPropertyId ? propertyIdByLegacy.get(String(legacyPropertyId)) : undefined;
    if (!propertyId) {
      warn(report, "document_orphan", ref);
      continue;
    }
    const status = mapDocumentStatus(document.status);
    if (status.approximated) warn(report, "document_status_approximated", `${ref}#${String(document.status)}`);
    warn(report, "document_file_not_copied", ref);
    const r = idFor(ref, "records");
    if (!r.isNew) continue;
    const spaceId = lease ? spaceIdByUnit.get(`${String(lease.propertyId)}:${String(lease.unitId)}`) : undefined;
    const agreementId = document.leaseId ? agreementIdByLease.get(String(document.leaseId)) : undefined;
    const tenantKey = document.tenantId ?? lease?.tenantId;
    const partyId = tenantKey ? partyIdByTenant.get(String(tenantKey)) : undefined;
    const expiry = dateOnly(document.expiresAt);
    plan.records.push({
      _id: r.id,
      ...base,
      kind: "document",
      propertyId,
      ...(spaceId ? { spaceId } : {}),
      ...(agreementId ? { agreementId } : {}),
      ...(partyId ? { partyId } : {}),
      title: text(document.name, 200) ?? "Document",
      status: status.status,
      data: {
        ...(text(document.type, 80) ?? text(document.category, 80) ? { documentType: text(document.type, 80) ?? text(document.category, 80) } : {}),
        ...(expiry ? { expiryDate: expiry } : {}),
        legacy: {
          category: typeof document.category === "string" ? document.category : null,
          status: typeof document.status === "string" ? document.status : null,
          // Le fichier lui-même (et ses accès, signatures, partages) reste dans les écrans d'origine : aucun lien n'est copié.
          fileInOriginalScreens: true,
        },
      },
      ...(expiry ? { sortDate: date(document.expiresAt) } : {}),
      legacyRef: ref,
    });
  }
}

/** Ce que le rapport doit compter une fois le plan d'un propriétaire établi. */
export function countPlan(report: CopyReport, plan: OwnerPlan) {
  const pairs: Array<[Exclude<CopyEntity, "organizations">, PlannedDoc[], keyof OwnerPlan["existing"]]> = [
    ["properties", plan.properties, "properties"],
    ["spaces", plan.spaces, "spaces"],
    ["parties", plan.parties, "parties"],
    ["agreements", plan.agreements, "agreements"],
    ["charges", plan.charges, "charges"],
    ["records", plan.records, "records"],
  ];
  for (const [entity, docs, key] of pairs) {
    report.counts[entity].toCreate += docs.length;
    report.counts[entity].existing += plan.existing[key];
  }
}
