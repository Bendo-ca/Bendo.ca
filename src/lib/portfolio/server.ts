import "server-only";

import mongoose from "mongoose";
import type { AuthenticatedAccessUser } from "@/lib/api-utils";
import { ownerPropertyFilter } from "@/lib/owner-scope";
import { roleAllows, type AccessArea } from "@/lib/platform/access";
import { resolveSectorAccess, type SectorContext } from "@/lib/platform/sector-access-server";
import { listWorkspacesForUser } from "@/lib/platform/workspace-server";
import { getSectorProfile } from "@/lib/sectors/profiles";
import { baseFilter } from "@/lib/sectors/server";
import { Application, Document, Inspection, Invoice, Lease, MaintenanceRequest, Property, User } from "@/models";
import SectorAgreement from "@/models/SectorAgreement";
import SectorCharge from "@/models/SectorCharge";
import SectorParty from "@/models/SectorParty";
import SectorProperty from "@/models/SectorProperty";
import SectorRecord from "@/models/SectorRecord";
import SectorSpace from "@/models/SectorSpace";
import {
  isWorkView,
  residentialAgreement,
  residentialApplication,
  residentialCharge,
  residentialDocument,
  residentialInspection,
  residentialMaintenance,
  residentialOccupants,
  hideCopiedLegacy,
  residentialProperty,
  sectorAgreement,
  sectorCharge,
  sectorOccupants,
  sectorProperty,
  sectorWorkRow,
  WORK_VIEW_RECORD_KINDS,
  type PortfolioRowByView,
  type PortfolioView,
  type ResidentialLookups,
  type SectorLookups,
} from "./model";

type Doc = Record<string, unknown>;

/** Plafond par collection : au-delà, la réponse le dit (`truncated`) au lieu de charger sans limite. */
const CAP = 2000;

const VIEW_AREA: Record<PortfolioView, AccessArea> = {
  properties: "assets",
  occupants: "occupancy",
  agreements: "occupancy",
  charges: "finance",
  maintenance: "operations",
  inspections: "operations",
  documents: "operations",
  applications: "occupancy",
};

export type PortfolioLoad<V extends PortfolioView> = {
  rows: PortfolioRowByView[V][];
  truncated: boolean;
  /** Secteurs que la personne a, mais dont l'accès à cette vue est refusé (rôle, abonnement, module). */
  denied: Array<{ sector: string; reason: string }>;
};

type Viewer = Parameters<typeof ownerPropertyFilter>[0];

const asDocs = (value: unknown): Doc[] => value as Doc[];
const idOf = (doc: Doc): string => String(doc._id);

// ---------------------------------------------------------------------------------------------
// Résidentiel d'origine : même isolation que l'ancien tableau de bord (voir lib/owner-scope.ts).
// L'administrateur voit tout ; un propriétaire ne voit que les propriétés dont il est propriétaire ou gestionnaire.

async function loadResidential<V extends PortfolioView>(user: Viewer, view: V, now: Date): Promise<{ rows: PortfolioRowByView[V][]; truncated: boolean }> {
  type Rows = PortfolioRowByView[V][];
  const empty = { rows: [] as Rows, truncated: false };
  const ownProperty = ownerPropertyFilter(user);

  if (view === "properties") {
    const properties = asDocs(
      await Property.find({ deletedAt: null, ...ownerPropertyFilter(user, "_id") })
        .select("name type address status isMultiUnit totalUnits units.status units.rentAmount approvalStatus")
        .sort({ name: 1 })
        .limit(CAP)
        .lean(),
    );
    return { rows: properties.map((property) => residentialProperty(property)) as unknown as Rows, truncated: properties.length >= CAP };
  }

  if (view === "charges") {
    const open = asDocs(
      await Invoice.find({ deletedAt: null, status: { $nin: ["paid", "cancelled"] }, ...ownProperty })
        .select("invoiceNumber tenantId propertyId category dueDate status totalAmount amountPaid")
        .sort({ dueDate: 1 })
        .limit(CAP)
        .lean(),
    );
    const settled = asDocs(
      await Invoice.find({ deletedAt: null, status: { $in: ["paid", "cancelled"] }, ...ownProperty })
        .select("invoiceNumber tenantId propertyId category dueDate status totalAmount amountPaid")
        .sort({ dueDate: -1 })
        .limit(CAP)
        .lean(),
    );
    const invoices = [...open, ...settled];
    if (invoices.length === 0) return empty;
    const lookups = await residentialLookups(invoices);
    return {
      rows: invoices.map((invoice) => residentialCharge(invoice, lookups, now)).filter((row): row is NonNullable<typeof row> => row !== null) as unknown as Rows,
      truncated: open.length >= CAP || settled.length >= CAP,
    };
  }

  if (view === "maintenance" || view === "inspections") {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const model = (view === "maintenance" ? MaintenanceRequest : Inspection) as unknown as mongoose.Model<any>;
    const select = view === "maintenance"
      ? "propertyId unitId tenantId title category priority status scheduledDate createdAt estimatedCost actualCost"
      : "propertyId tenantId type status scheduledDate completedDate items.requiresAttention";
    const found = asDocs(await model.find({ deletedAt: null, ...ownProperty }).select(select).sort({ createdAt: -1 }).limit(CAP).lean());
    if (found.length === 0) return empty;
    const lookups = await residentialLookups(found);
    const adapt = view === "maintenance" ? residentialMaintenance : residentialInspection;
    return { rows: found.map((doc) => adapt(doc, lookups)) as unknown as Rows, truncated: found.length >= CAP };
  }

  if (view === "applications") {
    // Un brouillon n'est pas une candidature reçue. Seuls les champs d'un résumé sont lus (voir residentialApplication).
    const applications = asDocs(
      await Application.find({ deletedAt: null, status: { $ne: "draft" }, ...ownProperty })
        .select("propertyId unitId status source createdAt personalInfo.firstName personalInfo.lastName")
        .sort({ createdAt: -1 })
        .limit(CAP)
        .lean(),
    );
    if (applications.length === 0) return empty;
    const lookups = await residentialLookups(applications);
    return { rows: applications.map((doc) => residentialApplication(doc, lookups)) as unknown as Rows, truncated: applications.length >= CAP };
  }

  if (view === "documents") {
    // Un propriétaire ne voit que les documents de ses propriétés ou des baux de ses propriétés ; l'administrateur voit tout.
    let scope: Doc = {};
    if (user.ownerScope) {
      const ownLeases = asDocs(await Lease.find({ deletedAt: null, ...ownProperty }).select("_id").limit(CAP).lean());
      scope = { $or: [ownProperty, { leaseId: { $in: ownLeases.map((lease) => lease._id) } }] };
    }
    const documents = asDocs(
      await Document.find({ deletedAt: null, ...scope }).select("name type category status expiresAt propertyId leaseId tenantId").sort({ createdAt: -1 }).limit(CAP).lean(),
    );
    if (documents.length === 0) return empty;
    // Un document attaché à un bail (sans immeuble propre) prend l'immeuble et le logement de ce bail.
    const leaseIds = [...new Set(documents.filter((doc) => !doc.propertyId && doc.leaseId).map((doc) => String(doc.leaseId)))];
    const leases = leaseIds.length ? asDocs(await Lease.find({ _id: { $in: leaseIds } }).select("propertyId unitId").lean()) : [];
    const leaseById = new Map(leases.map((lease) => [idOf(lease), lease]));
    const enriched = documents.map((doc) => {
      const lease = doc.leaseId ? leaseById.get(String(doc.leaseId)) : undefined;
      return lease ? { ...doc, propertyId: doc.propertyId ?? lease.propertyId, unitId: lease.unitId } : doc;
    });
    const lookups = await residentialLookups(enriched);
    return { rows: enriched.map((doc) => residentialDocument(doc, lookups)) as unknown as Rows, truncated: documents.length >= CAP };
  }

  // occupants et ententes (baux) partent des baux des propriétés visibles
  const leases = asDocs(
    await Lease.find({ deletedAt: null, ...ownProperty })
      .select("propertyId unitId tenantId status startDate endDate terms.rentAmount")
      .sort({ startDate: -1 })
      .limit(CAP)
      .lean(),
  );
  if (leases.length === 0) return empty;
  const lookups = await residentialLookups(leases);
  const rows = view === "agreements" ? leases.map((lease) => residentialAgreement(lease, lookups)) : residentialOccupants(leases, lookups);
  return { rows: rows as unknown as Rows, truncated: leases.length >= CAP };
}

/** Propriétés et personnes citées par des documents déjà filtrés par propriétaire : on ne charge que ce qui est cité. */
async function residentialLookups(docs: Doc[]): Promise<ResidentialLookups> {
  const propertyIds = [...new Set(docs.map((doc) => doc.propertyId).filter(Boolean).map(String))];
  const tenantIds = [...new Set(docs.map((doc) => doc.tenantId).filter(Boolean).map(String))];
  const [properties, tenants] = await Promise.all([
    propertyIds.length ? Property.find({ _id: { $in: propertyIds } }).select("name isMultiUnit units._id units.unitNumber").lean() : [],
    tenantIds.length ? User.find({ _id: { $in: tenantIds } }).select("firstName lastName name email phone").lean() : [],
  ]);
  return {
    properties: new Map(asDocs(properties).map((doc) => [idOf(doc), doc])),
    tenants: new Map(asDocs(tenants).map((doc) => [idOf(doc), doc])),
  };
}

// ---------------------------------------------------------------------------------------------
// Secteurs du moteur : l'organisation, le secteur, l'abonnement, le rôle et les immeubles assignés sont vérifiés par
// resolveSectorAccess et baseFilter, les mêmes règles que les écrans du secteur.

async function loadSector<V extends PortfolioView>(ctx: SectorContext, view: V, now: Date): Promise<{ rows: PortfolioRowByView[V][]; truncated: boolean }> {
  type Rows = PortfolioRowByView[V][];
  const profile = getSectorProfile(ctx.sector);
  if (!profile) return { rows: [] as Rows, truncated: false };

  const readsAssets = roleAllows(ctx.role, "assets", "read");
  const readsOccupancy = roleAllows(ctx.role, "occupancy", "read");
  const workView = isWorkView(view);
  const need = {
    properties: view === "properties" || view === "agreements" || view === "charges" || view === "occupants" || workView,
    spaces: view === "properties" || view === "agreements" || view === "occupants" || workView,
    parties: view === "occupants" || view === "agreements" || view === "charges" || workView,
    agreements: view === "properties" || view === "occupants" || view === "agreements",
  };

  const [properties, spaces, parties, agreements] = await Promise.all([
    need.properties && readsAssets ? SectorProperty.find(baseFilter(ctx, "properties")).limit(CAP).lean() : [],
    need.spaces && readsAssets ? SectorSpace.find(baseFilter(ctx, "spaces")).limit(CAP).lean() : [],
    need.parties && readsOccupancy ? SectorParty.find(baseFilter(ctx, "parties")).limit(CAP).lean() : [],
    need.agreements && readsOccupancy ? SectorAgreement.find(baseFilter(ctx, "agreements")).limit(CAP).lean() : [],
  ]);
  const propertyDocs = asDocs(properties);
  const spaceDocs = asDocs(spaces);
  const partyDocs = asDocs(parties);
  const agreementDocs = asDocs(agreements);

  const lookups: SectorLookups = {
    sector: ctx.sector,
    organizationId: ctx.organizationId,
    organizationName: ctx.organizationName,
    profile,
    properties: new Map(propertyDocs.map((doc) => [idOf(doc), doc])),
    spaces: new Map(spaceDocs.map((doc) => [idOf(doc), doc])),
    parties: new Map(partyDocs.map((doc) => [idOf(doc), doc])),
  };
  const truncated = [propertyDocs, spaceDocs, partyDocs, agreementDocs].some((list) => list.length >= CAP);

  switch (view) {
    case "properties": {
      const spacesByProperty = groupBy(spaceDocs, "propertyId");
      const agreementsByProperty = groupBy(agreementDocs, "propertyId");
      const rows = propertyDocs.map((property) => sectorProperty(property, spacesByProperty.get(idOf(property)) ?? [], agreementsByProperty.get(idOf(property)) ?? [], lookups, now));
      return { rows: rows as unknown as Rows, truncated };
    }
    case "occupants":
      return { rows: sectorOccupants(partyDocs, agreementDocs, lookups, now) as unknown as Rows, truncated };
    case "agreements":
      return { rows: agreementDocs.map((agreement) => sectorAgreement(agreement, lookups, now)) as unknown as Rows, truncated };
    case "maintenance":
    case "inspections":
    case "documents":
    case "applications": {
      // Chaque genre d'enregistrement a sa propre zone d'accès (par défaut l'exploitation) : même règle que l'onglet du secteur.
      const kinds = WORK_VIEW_RECORD_KINDS[view as "maintenance" | "inspections" | "documents" | "applications"]
        .filter((kind) => {
          const definition = profile.records.find((candidate) => candidate.kind === kind);
          return definition && roleAllows(ctx.role, definition.area ?? "operations", "read");
        });
      if (kinds.length === 0) return { rows: [] as Rows, truncated };
      const records = asDocs(await SectorRecord.find({ ...baseFilter(ctx, "records"), kind: { $in: kinds } }).sort({ sortDate: -1, createdAt: -1 }).limit(CAP).lean());
      const workOrderArea = profile.records.find((candidate) => candidate.kind === "work_order")?.area ?? "operations";
      const canAct = view === "maintenance" && roleAllows(ctx.role, workOrderArea, "write");
      const rows = records.map((record) => sectorWorkRow(record, lookups)).filter((row): row is NonNullable<typeof row> => row !== null);
      return { rows: (canAct ? rows.map((row) => ({ ...row, canAct: true })) : rows) as unknown as Rows, truncated: truncated || records.length >= CAP };
    }
    case "charges": {
      const open = asDocs(await SectorCharge.find({ ...baseFilter(ctx, "charges"), status: "pending" }).sort({ dueDate: 1 }).limit(CAP).lean());
      const settled = asDocs(await SectorCharge.find({ ...baseFilter(ctx, "charges"), status: { $in: ["paid", "void"] } }).sort({ dueDate: -1 }).limit(CAP).lean());
      const canAct = roleAllows(ctx.role, "finance", "write");
      return {
        rows: [...open, ...settled].map((charge) => ({ ...sectorCharge(charge, lookups, now), canAct })) as unknown as Rows,
        truncated: truncated || open.length >= CAP || settled.length >= CAP,
      };
    }
  }
}

function groupBy(docs: Doc[], field: string): Map<string, Doc[]> {
  const groups = new Map<string, Doc[]>();
  for (const doc of docs) {
    const key = String(doc[field] ?? "");
    groups.set(key, [...(groups.get(key) ?? []), doc]);
  }
  return groups;
}

// ---------------------------------------------------------------------------------------------

/**
 * Toutes les lignes d'une vue, tous secteurs confondus, pour la personne connectée.
 * Le résidentiel d'origine est réservé à l'administrateur et aux propriétaires (comme la carte « Résidentiel »).
 * Chaque secteur du moteur est vérifié séparément ; un secteur refusé est signalé dans `denied`, jamais montré.
 */
export async function loadPortfolio<V extends PortfolioView>(user: AuthenticatedAccessUser, view: V, now = new Date()): Promise<PortfolioLoad<V>> {
  const rows: PortfolioRowByView[V][] = [];
  const denied: PortfolioLoad<V>["denied"] = [];
  let truncated = false;

  if (user.isAdmin || user.isManager) {
    const residential = await loadResidential(user, view, now);
    rows.push(...residential.rows);
    truncated = truncated || residential.truncated;
  }

  const workspaces = await listWorkspacesForUser(user.id);
  const sectors = [...new Set(workspaces.map((workspace) => workspace.sector))].filter((sector) => getSectorProfile(sector));
  for (const sector of sectors) {
    const access = await resolveSectorAccess(user, sector, VIEW_AREA[view], "read");
    if (!access.ok) {
      denied.push({ sector, reason: access.reason });
      continue;
    }
    const loaded = await loadSector(access.context, view, now);
    rows.push(...loaded.rows);
    truncated = truncated || loaded.truncated;
  }
  // Une fiche déjà copiée dans le moteur n'apparaît qu'une fois : la copie remplace l'originale (`hideCopiedLegacy`).
  return { rows: hideCopiedLegacy(rows), truncated, denied };
}
