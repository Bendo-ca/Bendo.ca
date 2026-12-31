import "server-only";

import mongoose from "mongoose";
import { getAuthUserById } from "@/lib/auth-sql";
import { eligibleForOwnerOrganization, autoOrganizationIdFor, planOwnerOrganization, type OwnerOrganizationCandidate } from "@/lib/platform/owner-organization";
import { provisionOwnerOrganization } from "@/lib/platform/owner-organization-server";
import { normalizeOrgRole } from "@/lib/platform/access";
import { Document, Inspection, Invoice, Lease, MaintenanceRequest, Property, User } from "@/models";
import Organization from "@/models/Organization";
import OrganizationMember from "@/models/OrganizationMember";
import SectorAgreement from "@/models/SectorAgreement";
import SectorCharge from "@/models/SectorCharge";
import SectorParty from "@/models/SectorParty";
import SectorProperty from "@/models/SectorProperty";
import SectorRecord from "@/models/SectorRecord";
import SectorSpace from "@/models/SectorSpace";
import {
  COPY_SECTOR,
  countPlan,
  newCopyReport,
  planOwnerCopy,
  warn,
  type CopyReport,
  type LegacyDocument,
  type LegacyInspection,
  type LegacyInvoice,
  type LegacyLease,
  type LegacyMaintenance,
  type LegacyProperty,
  type LegacyTenant,
  type OwnerPlan,
  type PlannedDoc,
} from "./copy-model";

/**
 * Copie des données résidentielles d'origine (propriétés, logements, locataires, baux, factures) vers le moteur des
 * secteurs, une organisation par propriétaire.
 *
 * Garanties :
 *  - en essai à blanc (`apply: false`, le défaut), rien n'est écrit : seul le rapport change ;
 *  - rien n'est jamais supprimé ni modifié dans les données d'origine : on lit, on ajoute côté moteur ;
 *  - idempotent : chaque fiche copiée garde sa référence d'origine ; relancer ne crée que ce qui manque ;
 *  - un propriétaire à la fois : une erreur sur l'un n'empêche pas les autres (elle est notée dans le rapport).
 */
export type CopyOptions = {
  apply: boolean;
  /** Limite la copie à un seul propriétaire (identifiant de son compte). */
  ownerId?: string;
  now?: Date;
  /** Reçoit une ligne de progression par propriétaire. */
  log?: (message: string) => void;
};

export type CopyResult = CopyReport & { errors: Array<{ ownerRef: string; message: string }> };

type Doc = Record<string, unknown>;
const oid = (value: string) => new mongoose.Types.ObjectId(value);

/** Référence d'un propriétaire dans le rapport : jamais son nom ni son courriel. */
const ownerRefOf = (ownerId: string) => `owner:${ownerId}`;

async function existingRefs(organizationId: string): Promise<Map<string, string>> {
  const org = oid(organizationId);
  const out = new Map<string, string>();
  const withLegacy = [SectorProperty, SectorSpace, SectorParty, SectorAgreement, SectorRecord] as const;
  for (const model of withLegacy) {
    const docs = (await (model as unknown as mongoose.Model<Doc>).find({ organizationId: org, legacyRef: { $type: "string" } }).select("_id legacyRef").lean()) as unknown as Doc[];
    for (const doc of docs) out.set(String(doc.legacyRef), String(doc._id));
  }
  const charges = (await SectorCharge.find({ organizationId: org, reference: { $type: "string" } }).select("_id reference").lean()) as unknown as Doc[];
  for (const doc of charges) if (String(doc.reference).startsWith("legacy:Invoice:")) out.set(String(doc.reference), String(doc._id));
  return out;
}

/** Insertion sans doublon : si la fiche existe déjà (même référence), elle est laissée telle quelle. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function insertMissing(model: mongoose.Model<any>, docs: PlannedDoc[], refField: "legacyRef" | "reference") {
  if (docs.length === 0) return;
  const BATCH = 500;
  for (let start = 0; start < docs.length; start += BATCH) {
    const slice = docs.slice(start, start + BATCH);
    await model.bulkWrite(
      slice.map((doc) => {
        // Les deux champs du filtre (organisation et référence d'origine) s'inscrivent d'eux-mêmes à la création.
        const { _id, organizationId, [refField]: reference, ...rest } = doc;
        const filter = { organizationId: oid(String(organizationId)), [refField]: reference };
        return { updateOne: { filter, update: { $setOnInsert: { _id: oid(_id), ...rest } }, upsert: true } };
      }),
      { ordered: true },
    );
  }
}

async function applyPlan(plan: OwnerPlan) {
  await insertMissing(SectorProperty, plan.properties, "legacyRef");
  await insertMissing(SectorSpace, plan.spaces, "legacyRef");
  await insertMissing(SectorParty, plan.parties, "legacyRef");
  await insertMissing(SectorAgreement, plan.agreements, "legacyRef");
  await insertMissing(SectorCharge, plan.charges, "reference");
  await insertMissing(SectorRecord, plan.records, "legacyRef");
}

/** Organisation actuelle du propriétaire, ou celle qui lui serait créée (essai à blanc : sans rien écrire). */
async function organizationIdFor(ownerId: string): Promise<{ organizationId: string; willCreate: boolean }> {
  const memberships = await OrganizationMember.find({ userId: ownerId, isActive: true }).lean();
  const adminMemberships = memberships.filter((membership) => ["org_owner", "org_admin"].includes(normalizeOrgRole(membership.role)));
  const organizations = adminMemberships.length
    ? await Organization.find({ _id: { $in: adminMemberships.map((membership) => membership.organizationId) }, status: "active" }).lean()
    : [];
  const candidates: OwnerOrganizationCandidate[] = organizations.map((organization) => ({
    organizationId: String(organization._id),
    createdAtMs: organization.createdAt ? new Date(organization.createdAt).getTime() : 0,
    enabledSectors: organization.enabledSectors ?? [],
  }));
  const plan = planOwnerOrganization(ownerId, candidates);
  const exists = plan.action === "create" ? Boolean(await Organization.exists({ _id: oid(autoOrganizationIdFor(ownerId)) })) : true;
  return { organizationId: plan.organizationId, willCreate: plan.action === "create" && !exists };
}

export async function copyResidentialToEngine(options: CopyOptions): Promise<CopyResult> {
  const now = options.now ?? new Date();
  const log = options.log ?? (() => undefined);
  const report = newCopyReport(options.apply ? "apply" : "dry-run");
  const errors: CopyResult["errors"] = [];

  // Les index d'unicité (une fiche copiée par référence d'origine) doivent exister avant d'écrire : création idempotente.
  if (options.apply) await Promise.all([SectorProperty, SectorSpace, SectorParty, SectorAgreement, SectorCharge, SectorRecord].map((model) => model.createIndexes()));

  const filter: Doc = { deletedAt: null };
  if (options.ownerId) filter.ownerId = oid(options.ownerId);
  const properties = (await Property.find(filter).lean()) as unknown as LegacyProperty[];

  const byOwner = new Map<string, LegacyProperty[]>();
  for (const property of properties) {
    const key = String(property.ownerId ?? "");
    byOwner.set(key, [...(byOwner.get(key) ?? []), property]);
  }

  for (const [ownerId, ownerProperties] of byOwner) {
    const ownerRef = ownerRefOf(ownerId);
    try {
      const owner = ownerId ? await getAuthUserById(ownerId) : null;
      if (!owner) {
        for (const property of ownerProperties) warn(report, "owner_not_found", `Property:${String(property._id)}`);
        continue;
      }
      const role = String(owner.role ?? "");
      const isActive = owner.isActive !== false;
      if (role === "admin") {
        for (const property of ownerProperties) warn(report, "owner_is_admin", `Property:${String(property._id)}`);
        continue;
      }
      if (!eligibleForOwnerOrganization({ isAdmin: false, isManager: role === "manager", isActive })) {
        for (const property of ownerProperties) warn(report, role === "manager" ? "owner_inactive" : "owner_not_found", `Property:${String(property._id)}`);
        continue;
      }
      report.owners += 1;

      const { organizationId, willCreate } = await organizationIdFor(ownerId);
      if (willCreate) report.counts.organizations.toCreate += 1;
      else report.counts.organizations.existing += 1;

      const propertyIds = ownerProperties.map((property) => property._id);
      const leases = (await Lease.find({ propertyId: { $in: propertyIds }, deletedAt: null }).lean()) as unknown as LegacyLease[];
      const invoices = (await Invoice.find({ propertyId: { $in: propertyIds }, deletedAt: null }).lean()) as unknown as LegacyInvoice[];
      const leaseIds = leases.map((lease) => lease._id);
      const maintenance = (await MaintenanceRequest.find({ propertyId: { $in: propertyIds }, deletedAt: null }).lean()) as unknown as LegacyMaintenance[];
      const inspections = (await Inspection.find({ propertyId: { $in: propertyIds }, deletedAt: null }).lean()) as unknown as LegacyInspection[];
      // Documents : ceux des propriétés de ce propriétaire ou de ses baux. Seules les données descriptives sont lues (jamais le fichier ni les signatures).
      const documents = (await Document.find({ deletedAt: null, $or: [{ propertyId: { $in: propertyIds } }, { leaseId: { $in: leaseIds } }] })
        .select("name type category status expiresAt propertyId leaseId tenantId createdAt")
        .lean()) as unknown as LegacyDocument[];
      const tenantIds = [...new Set(leases.map((lease) => String(lease.tenantId)))];
      const tenantDocs = tenantIds.length ? ((await User.find({ _id: { $in: tenantIds.map(oid) } }).select("firstName lastName name email phone").lean()) as unknown as LegacyTenant[]) : [];
      const tenants = new Map(tenantDocs.map((tenant) => [String(tenant._id), tenant]));

      const existing = willCreate ? new Map<string, string>() : await existingRefs(organizationId);
      const plan = planOwnerCopy({ organizationId, existing, properties: ownerProperties, leases, tenants, invoices, maintenance, inspections, documents, now }, report);
      countPlan(report, plan);

      if (options.apply) {
        const provisioned = await provisionOwnerOrganization({ id: ownerId, role, firstName: owner.firstName, lastName: owner.lastName, email: owner.email });
        if (provisioned.organizationId !== organizationId) throw new Error("L'organisation du propriétaire a changé pendant la copie : relancez l'outil.");
        await applyPlan(plan);
      }
      log(`${ownerRef} : ${plan.properties.length} propriété(s), ${plan.spaces.length} logement(s), ${plan.parties.length} locataire(s), ${plan.agreements.length} bail(s), ${plan.charges.length} frais, ${plan.records.length} enregistrement(s) d'entretien/inspection/document à ${options.apply ? "copier" : "copier (essai à blanc)"}`);
    } catch (error) {
      errors.push({ ownerRef, message: error instanceof Error ? error.message : String(error) });
      log(`${ownerRef} : erreur, passage au suivant`);
    }
  }
  return { ...report, errors };
}

export { COPY_SECTOR };
