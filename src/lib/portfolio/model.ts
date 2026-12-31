/**
 * Portefeuille unifié : une seule forme de données pour toutes les propriétés, tous les occupants, toutes les ententes
 * et tous les frais, que la source soit le résidentiel d'origine ou le moteur des secteurs.
 *
 * Ce fichier est « pur » : il ne touche ni la base de données ni React. Le serveur lui donne des documents bruts, il rend
 * des lignes communes (montants en cents) que les pages affichent avec le vocabulaire du secteur de chaque ligne.
 * Rien ici ne décide qui a le droit de voir quoi : l'isolation (propriétaire, organisation, abonnement, rôle) est
 * appliquée par le serveur avant que les documents n'arrivent ici.
 */
import type { PropertySector } from "@/lib/platform/catalog";
import { getSectorProfile } from "@/lib/sectors/profiles";
import { residentialProfile } from "@/lib/sectors/profiles/residential";
import { monthlyEquivalentCents } from "@/lib/sectors/calc/common";
import type { Label, OptionDef, RatePeriod, SectorProfile } from "@/lib/sectors/types";

export const PORTFOLIO_VIEWS = ["properties", "occupants", "agreements", "charges", "maintenance", "inspections", "documents", "applications"] as const;
export type PortfolioView = (typeof PORTFOLIO_VIEWS)[number];

export function isPortfolioView(value: unknown): value is PortfolioView {
  return typeof value === "string" && (PORTFOLIO_VIEWS as readonly string[]).includes(value);
}

export type PortfolioSource = "residential" | "sector";

type Base = {
  /** Identifiant unique dans la liste (la source en fait partie : un même id ne peut pas se répéter entre deux sources). */
  key: string;
  id: string;
  source: PortfolioSource;
  sector: PropertySector;
  organizationId?: string;
  organizationName?: string;
  /** Écran où la ligne se gère (écran d'origine pour le résidentiel, écran du secteur sinon). */
  href: string;
  /**
   * Identité de l'enregistrement d'origine : posée sur la ligne d'origine, et sur la ligne du moteur quand elle en est la copie.
   * Quand les deux existent, la copie du moteur remplace la ligne d'origine (voir `hideCopiedLegacy`).
   */
  legacyRef?: string | null;
  /**
   * Vrai quand la personne peut agir sur la ligne depuis la liste (« Marquer payé », « Marquer terminé »). Même règle de rôle
   * que l'écran du secteur ; le serveur la revérifie à chaque action. Absent : lecture seule.
   */
  canAct?: boolean;
};

export type PortfolioProperty = Base & {
  name: string;
  address: string;
  kind: Label | null;
  spaces: number;
  occupiedSpaces: number;
  inPlaceMonthlyCents: number;
  status: "active" | "pending" | "archived";
};

export type PortfolioOccupant = Base & {
  name: string;
  email: string | null;
  phone: string | null;
  role: Label;
  propertyName: string | null;
  spaceLabel: string | null;
  activeAgreements: number;
  status: "active" | "former";
};

export type PortfolioAgreement = Base & {
  partyName: string;
  propertyName: string;
  spaceLabel: string;
  type: Label;
  statusDetail: Label | null;
  startDate: string | null;
  endDate: string | null;
  rateCents: number;
  ratePeriod: RatePeriod;
  status: "active" | "pending" | "ended";
};

export type PortfolioCharge = Base & {
  title: string;
  kind: Label;
  partyName: string | null;
  propertyName: string | null;
  dueDate: string | null;
  amountCents: number;
  paidCents: number;
  status: "open" | "overdue" | "paid" | "void";
};

/**
 * Entretien, inspections et documents partagent une même forme : un titre, un immeuble et un espace, une date, un état
 * simplifié (à suivre, terminé, clos) et le détail de l'état d'origine. Le détail reste fidèle à la source (soumise,
 * assignée, à corriger, signé…), l'état simplifié sert aux filtres communs.
 */
export type PortfolioWorkKind = "maintenance" | "inspection" | "document" | "application";
export type PortfolioWork = Base & {
  workKind: PortfolioWorkKind;
  title: string;
  category: Label | null;
  propertyName: string | null;
  spaceLabel: string | null;
  partyName: string | null;
  date: string | null;
  priority: "low" | "normal" | "high" | "urgent" | null;
  costCents: number | null;
  status: "open" | "done" | "closed";
  statusDetail: Label | null;
};

export type PortfolioRowByView = {
  properties: PortfolioProperty;
  occupants: PortfolioOccupant;
  agreements: PortfolioAgreement;
  charges: PortfolioCharge;
  maintenance: PortfolioWork;
  inspections: PortfolioWork;
  documents: PortfolioWork;
  applications: PortfolioWork;
};

export type PortfolioWorkView = "maintenance" | "inspections" | "documents" | "applications";
export const PORTFOLIO_WORK_VIEWS: readonly PortfolioWorkView[] = ["maintenance", "inspections", "documents", "applications"];
export function isWorkView(view: PortfolioView): view is PortfolioWorkView {
  return (PORTFOLIO_WORK_VIEWS as readonly string[]).includes(view);
}

/** Vue qui montre chaque genre d'enregistrement, et inversement. */
export const WORK_VIEW_KIND: Record<PortfolioWorkView, PortfolioWorkKind> = {
  maintenance: "maintenance",
  inspections: "inspection",
  documents: "document",
  applications: "application",
};
/**
 * Genres d'enregistrement du moteur qui correspondent à chaque vue. Les « candidatures » sont, selon le secteur, une
 * demande d'admission (résidences étudiantes), une liste d'attente (résidences pour aînés) ou une demande de réservation
 * (hôtellerie) : un secteur n'en offre en général qu'un seul.
 */
export const WORK_VIEW_RECORD_KINDS: Record<PortfolioWorkView, readonly string[]> = {
  maintenance: ["work_order"],
  inspections: ["inspection"],
  documents: ["document"],
  applications: ["application", "waitlist_entry", "inquiry"],
};

// ---------------------------------------------------------------------------------------------
// Vocabulaire

/** Vocabulaire du résidentiel d'origine : le même que celui du profil « Résidentiel » du moteur, éteint ou non. */
export const RESIDENTIAL_TERMS: SectorProfile["terms"] = residentialProfile.terms;

export function termsFor(sector: string): SectorProfile["terms"] {
  return getSectorProfile(sector)?.terms ?? RESIDENTIAL_TERMS;
}

const LEGACY_PROPERTY_TYPES: Record<string, Label> = {
  apartment: { fr: "Appartement", en: "Apartment" },
  house: { fr: "Maison", en: "House" },
  condo: { fr: "Condo", en: "Condo" },
  townhouse: { fr: "Maison de ville", en: "Townhouse" },
  duplex: { fr: "Duplex", en: "Duplex" },
  triplex: { fr: "Triplex", en: "Triplex" },
  plex: { fr: "Quadruplex et plus", en: "Fourplex and larger" },
  multi_unit: { fr: "Immeuble à logements", en: "Apartment building" },
  studio: { fr: "Studio", en: "Studio" },
  room: { fr: "Chambre", en: "Room" },
  commercial: { fr: "Commercial", en: "Commercial" },
  office: { fr: "Bureau", en: "Office" },
  retail: { fr: "Commerce de détail", en: "Retail" },
};

const LEGACY_CHARGE_KINDS: Record<string, Label> = {
  rent: { fr: "Loyer", en: "Rent" },
  security_deposit: { fr: "Dépôt de garantie", en: "Security deposit" },
  late_fee: { fr: "Frais de retard", en: "Late fee" },
  application_fee: { fr: "Frais de demande", en: "Application fee" },
  move_in_fee: { fr: "Frais d'emménagement", en: "Move-in fee" },
  move_out_fee: { fr: "Frais de déménagement", en: "Move-out fee" },
  pet_deposit: { fr: "Dépôt pour animal", en: "Pet deposit" },
  pet_rent: { fr: "Loyer pour animal", en: "Pet rent" },
  parking_fee: { fr: "Stationnement", en: "Parking" },
  storage_fee: { fr: "Rangement", en: "Storage" },
  electricity: { fr: "Électricité", en: "Electricity" },
  water_sewer: { fr: "Eau et égouts", en: "Water and sewer" },
  gas: { fr: "Gaz", en: "Gas" },
  utility: { fr: "Services publics", en: "Utilities" },
  maintenance: { fr: "Entretien", en: "Maintenance" },
  repair: { fr: "Réparation", en: "Repair" },
  cleaning: { fr: "Nettoyage", en: "Cleaning" },
  management_fee: { fr: "Frais de gestion", en: "Management fee" },
  insurance: { fr: "Assurance", en: "Insurance" },
  other: { fr: "Autre", en: "Other" },
};

function humanize(id: string): Label {
  const text = id.replace(/[_-]+/g, " ").trim();
  const label = text ? text.charAt(0).toUpperCase() + text.slice(1) : "—";
  return { fr: label, en: label };
}

function labelOf(options: readonly OptionDef[] | undefined, id: string): Label {
  return options?.find((option) => option.id === id)?.label ?? humanize(id);
}

// ---------------------------------------------------------------------------------------------
// Petits utilitaires

type Doc = Record<string, unknown>;

const str = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const id = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "object" && value !== null && "_id" in value) return String((value as { _id: unknown })._id);
  return String(value);
};

export const toCents = (dollars: unknown): number => Math.round(num(dollars) * 100);

/** Identité des enregistrements d'origine, telle que l'outil de copie la pose sur les fiches du moteur. */
export const legacyRefs = {
  property: (value: unknown) => `Property:${String(value)}`,
  unit: (propertyId: unknown, unitId: unknown) => `Property:${String(propertyId)}:unit:${String(unitId)}`,
  tenant: (value: unknown) => `User:${String(value)}`,
  lease: (value: unknown) => `Lease:${String(value)}`,
  /** Les frais n'ont pas de champ `legacyRef` : leur `reference` (unique par organisation) joue ce rôle. */
  invoice: (value: unknown) => `legacy:Invoice:${String(value)}`,
  maintenance: (value: unknown) => `MaintenanceRequest:${String(value)}`,
  inspection: (value: unknown) => `Inspection:${String(value)}`,
  document: (value: unknown) => `Document:${String(value)}`,
};

/**
 * Une fois une fiche copiée dans le moteur, la copie remplace l'originale dans le portefeuille : une seule ligne, jamais deux.
 * Une ligne d'origine ne disparaît que si la personne voit aussi sa copie (sinon elle resterait sans rien).
 */
export function hideCopiedLegacy<T extends { source: PortfolioSource; legacyRef?: string | null }>(rows: readonly T[]): T[] {
  const copied = new Set(rows.filter((row) => row.source === "sector" && row.legacyRef).map((row) => row.legacyRef as string));
  if (copied.size === 0) return [...rows];
  return rows.filter((row) => !(row.source === "residential" && row.legacyRef && copied.has(row.legacyRef)));
}

function iso(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function startOfDayMs(value: Date): number {
  return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
}

function joinAddress(parts: unknown[]): string {
  return parts.map(str).filter(Boolean).join(", ");
}

export function tenantDisplayName(user: Doc | undefined | null): string {
  if (!user) return "—";
  const full = [str(user.firstName), str(user.lastName)].filter(Boolean).join(" ");
  return full || str(user.name) || str(user.email) || "—";
}

// ---------------------------------------------------------------------------------------------
// Résidentiel d'origine (montants en dollars dans la base, en cents ici)

const RESIDENTIAL_BASE = { source: "residential", sector: "residential" } as const;

export function residentialProperty(property: Doc): PortfolioProperty {
  const propertyId = id(property._id);
  const units = Array.isArray(property.units) ? (property.units as Doc[]) : [];
  const multi = property.isMultiUnit === true;
  const spaces = multi ? units.length || num(property.totalUnits) || 1 : 1;
  let occupied = 0;
  let monthly = 0;
  if (multi && units.length > 0) {
    for (const unit of units) {
      if (unit.status === "occupied") {
        occupied += 1;
        monthly += toCents(unit.rentAmount);
      }
    }
  } else if (property.status === "occupied") {
    occupied = 1;
    monthly = toCents((units[0] as Doc | undefined)?.rentAmount);
  }
  const address = (property.address ?? {}) as Doc;
  const type = str(property.type).toLowerCase();
  return {
    ...RESIDENTIAL_BASE,
    key: `residential:${propertyId}`,
    id: propertyId,
    legacyRef: legacyRefs.property(propertyId),
    name: str(property.name) || "—",
    address: joinAddress([address.street, address.city, address.state]),
    kind: type ? LEGACY_PROPERTY_TYPES[type] ?? humanize(type) : null,
    spaces,
    occupiedSpaces: Math.min(occupied, spaces),
    inPlaceMonthlyCents: monthly,
    status: property.approvalStatus === "pending" ? "pending" : "active",
    href: `/dashboard/properties/${propertyId}`,
  };
}

const LEASE_ENDED = new Set(["expired", "terminated", "renewed"]);

export function residentialAgreementStatus(status: unknown): PortfolioAgreement["status"] {
  const value = str(status);
  if (value === "active") return "active";
  if (LEASE_ENDED.has(value)) return "ended";
  return "pending";
}

const LEASE_STATUS_LABELS: Record<string, Label> = {
  draft: { fr: "Brouillon", en: "Draft" },
  pending: { fr: "En attente", en: "Pending" },
  pending_signature: { fr: "En attente de signature", en: "Awaiting signature" },
  active: { fr: "Actif", en: "Active" },
  expired: { fr: "Expiré", en: "Expired" },
  terminated: { fr: "Résilié", en: "Terminated" },
  renewed: { fr: "Renouvelé", en: "Renewed" },
};

function unitLabel(property: Doc | undefined, unitId: unknown): string {
  if (!property) return "—";
  const units = Array.isArray(property.units) ? (property.units as Doc[]) : [];
  const wanted = id(unitId);
  const unit = wanted ? units.find((candidate) => id(candidate._id) === wanted) : undefined;
  return str(unit?.unitNumber) || (property.isMultiUnit === true ? "—" : "1");
}

export type ResidentialLookups = {
  properties: Map<string, Doc>;
  tenants: Map<string, Doc>;
};

export function residentialAgreement(lease: Doc, lookups: ResidentialLookups): PortfolioAgreement {
  const leaseId = id(lease._id);
  const property = lookups.properties.get(id(lease.propertyId));
  const status = str(lease.status);
  return {
    ...RESIDENTIAL_BASE,
    legacyRef: legacyRefs.lease(leaseId),
    key: `residential:${leaseId}`,
    id: leaseId,
    partyName: tenantDisplayName(lookups.tenants.get(id(lease.tenantId))),
    propertyName: str(property?.name) || "—",
    spaceLabel: unitLabel(property, lease.unitId),
    type: RESIDENTIAL_TERMS.agreement,
    statusDetail: LEASE_STATUS_LABELS[status] ?? humanize(status || "draft"),
    startDate: iso(lease.startDate),
    endDate: iso(lease.endDate),
    rateCents: toCents(lease.rentAmount ?? (lease.terms as Doc | undefined)?.rentAmount),
    ratePeriod: "month",
    status: residentialAgreementStatus(status),
    href: `/dashboard/leases/${leaseId}`,
  };
}

/** Un locataire d'origine, déduit de ses baux sur les propriétés visibles (un seul rang par personne). */
export function residentialOccupants(leases: Doc[], lookups: ResidentialLookups): PortfolioOccupant[] {
  const byTenant = new Map<string, Doc[]>();
  for (const lease of leases) {
    const tenantId = id(lease.tenantId);
    if (!tenantId) continue;
    byTenant.set(tenantId, [...(byTenant.get(tenantId) ?? []), lease]);
  }
  const rows: PortfolioOccupant[] = [];
  for (const [tenantId, tenantLeases] of byTenant) {
    const active = tenantLeases.filter((lease) => str(lease.status) === "active");
    const reference = active[0] ?? tenantLeases[0];
    const property = lookups.properties.get(id(reference.propertyId));
    const tenant = lookups.tenants.get(tenantId);
    rows.push({
      ...RESIDENTIAL_BASE,
      legacyRef: legacyRefs.tenant(tenantId),
      key: `residential:${tenantId}`,
      id: tenantId,
      name: tenantDisplayName(tenant),
      email: str(tenant?.email) || null,
      phone: str(tenant?.phone) || null,
      role: RESIDENTIAL_TERMS.party,
      propertyName: str(property?.name) || null,
      spaceLabel: property ? unitLabel(property, reference.unitId) : null,
      activeAgreements: active.length,
      status: active.length > 0 ? "active" : "former",
      href: `/dashboard/tenants/${tenantId}`,
    });
  }
  return rows;
}

export function residentialCharge(invoice: Doc, lookups: ResidentialLookups, now: Date): PortfolioCharge | null {
  const status = str(invoice.status);
  const invoiceId = id(invoice._id);
  const total = toCents(invoice.totalAmount);
  const paid = toCents(invoice.amountPaid);
  const dueDate = iso(invoice.dueDate);
  const property = lookups.properties.get(id(invoice.propertyId));
  const category = str(invoice.category).toLowerCase();
  let normalized: PortfolioCharge["status"];
  if (status === "cancelled") normalized = "void";
  else if (status === "paid" || (total > 0 && paid >= total)) normalized = "paid";
  else if (status === "scheduled" && !invoice.dueDate) normalized = "open";
  else normalized = dueDate !== null && startOfDayMs(new Date(dueDate)) < startOfDayMs(now) ? "overdue" : "open";
  return {
    ...RESIDENTIAL_BASE,
    legacyRef: legacyRefs.invoice(invoiceId),
    key: `residential:${invoiceId}`,
    id: invoiceId,
    title: str(invoice.invoiceNumber) || invoiceId,
    kind: category ? LEGACY_CHARGE_KINDS[category] ?? humanize(category) : LEGACY_CHARGE_KINDS.other,
    partyName: tenantDisplayName(lookups.tenants.get(id(invoice.tenantId))),
    propertyName: str(property?.name) || null,
    dueDate,
    amountCents: total,
    paidCents: Math.min(paid, total || paid),
    status: normalized,
    href: `/dashboard/leases/invoices/${invoiceId}`,
  };
}

// ---------------------------------------------------------------------------------------------
// Entretien, inspections et documents du résidentiel d'origine

const MAINTENANCE_STATUS: Record<string, { status: PortfolioWork["status"]; label: Label }> = {
  submitted: { status: "open", label: { fr: "Soumise", en: "Submitted" } },
  assigned: { status: "open", label: { fr: "Assignée", en: "Assigned" } },
  in_progress: { status: "open", label: { fr: "En cours", en: "In progress" } },
  completed: { status: "done", label: { fr: "Terminée", en: "Completed" } },
  cancelled: { status: "closed", label: { fr: "Annulée", en: "Cancelled" } },
};

const MAINTENANCE_CATEGORIES: Record<string, Label> = {
  Plumbing: { fr: "Plomberie", en: "Plumbing" },
  Electrical: { fr: "Électricité", en: "Electrical" },
  HVAC: { fr: "Chauffage et ventilation", en: "Heating and ventilation" },
  Appliances: { fr: "Électroménagers", en: "Appliances" },
  Flooring: { fr: "Planchers", en: "Flooring" },
  Painting: { fr: "Peinture", en: "Painting" },
  Roofing: { fr: "Toiture", en: "Roofing" },
  Windows: { fr: "Fenêtres", en: "Windows" },
  Doors: { fr: "Portes", en: "Doors" },
  Landscaping: { fr: "Aménagement paysager", en: "Landscaping" },
  Cleaning: { fr: "Nettoyage", en: "Cleaning" },
  "Pest Control": { fr: "Extermination", en: "Pest control" },
  Security: { fr: "Sécurité", en: "Security" },
  "General Repair": { fr: "Réparations générales", en: "General repair" },
  Emergency: { fr: "Urgence", en: "Emergency" },
  Other: { fr: "Autre", en: "Other" },
};

const MAINTENANCE_PRIORITY: Record<string, NonNullable<PortfolioWork["priority"]>> = { low: "low", medium: "normal", high: "high", emergency: "urgent" };

const INSPECTION_TYPES: Record<string, Label> = {
  move_in: { fr: "Inspection d'emménagement", en: "Move-in inspection" },
  move_out: { fr: "Inspection de déménagement", en: "Move-out inspection" },
  routine: { fr: "Inspection de routine", en: "Routine inspection" },
  maintenance: { fr: "Inspection d'entretien", en: "Maintenance inspection" },
};

const DOCUMENT_STATUS: Record<string, { status: PortfolioWork["status"]; label: Label }> = {
  active: { status: "open", label: { fr: "Actif", en: "Active" } },
  pending: { status: "open", label: { fr: "En attente", en: "Pending" } },
  draft: { status: "open", label: { fr: "Brouillon", en: "Draft" } },
  signed: { status: "done", label: { fr: "Signé", en: "Signed" } },
  expired: { status: "closed", label: { fr: "Expiré", en: "Expired" } },
  archived: { status: "closed", label: { fr: "Archivé", en: "Archived" } },
};

function plain(text: string): Label {
  return { fr: text, en: text };
}

export function residentialMaintenance(request: Doc, lookups: ResidentialLookups): PortfolioWork {
  const requestId = id(request._id);
  const property = lookups.properties.get(id(request.propertyId));
  const known = MAINTENANCE_STATUS[str(request.status)];
  const category = str(request.category);
  const cost = request.actualCost ?? request.estimatedCost;
  return {
    ...RESIDENTIAL_BASE,
    legacyRef: legacyRefs.maintenance(requestId),
    key: `residential:maintenance:${requestId}`,
    id: requestId,
    href: "/dashboard/maintenance",
    workKind: "maintenance",
    title: str(request.title) || "—",
    category: category ? MAINTENANCE_CATEGORIES[category] ?? plain(category) : null,
    propertyName: str(property?.name) || null,
    spaceLabel: request.unitId ? unitLabel(property, request.unitId) : null,
    partyName: request.tenantId ? tenantDisplayName(lookups.tenants.get(id(request.tenantId))) : null,
    date: iso(request.scheduledDate) ?? iso(request.createdAt),
    priority: MAINTENANCE_PRIORITY[str(request.priority)] ?? null,
    costCents: cost === undefined || cost === null ? null : toCents(cost),
    status: known?.status ?? "open",
    statusDetail: known?.label ?? (str(request.status) ? humanize(str(request.status)) : null),
  };
}

export function residentialInspection(inspection: Doc, lookups: ResidentialLookups): PortfolioWork {
  const inspectionId = id(inspection._id);
  const property = lookups.properties.get(id(inspection.propertyId));
  const items = Array.isArray(inspection.items) ? (inspection.items as Doc[]) : [];
  const needsAttention = items.some((item) => item.requiresAttention === true);
  const state = str(inspection.status);
  let status: PortfolioWork["status"] = "open";
  let detail: Label | null = null;
  if (state === "completed") {
    status = needsAttention ? "open" : "done";
    detail = needsAttention ? { fr: "À corriger", en: "Needs action" } : { fr: "Terminée", en: "Completed" };
  } else if (state === "cancelled") {
    status = "closed";
    detail = { fr: "Annulée", en: "Cancelled" };
  } else if (state === "in_progress") {
    detail = { fr: "En cours", en: "In progress" };
  } else {
    detail = { fr: "Planifiée", en: "Scheduled" };
  }
  return {
    ...RESIDENTIAL_BASE,
    legacyRef: legacyRefs.inspection(inspectionId),
    key: `residential:inspection:${inspectionId}`,
    id: inspectionId,
    href: "/dashboard/inspections",
    workKind: "inspection",
    title: str(property?.name) || "—",
    category: INSPECTION_TYPES[str(inspection.type)] ?? (str(inspection.type) ? humanize(str(inspection.type)) : null),
    propertyName: str(property?.name) || null,
    spaceLabel: null,
    partyName: inspection.tenantId ? tenantDisplayName(lookups.tenants.get(id(inspection.tenantId))) : null,
    date: iso(inspection.completedDate) ?? iso(inspection.scheduledDate),
    priority: null,
    costCents: null,
    status,
    statusDetail: detail,
  };
}

export function residentialDocument(document: Doc, lookups: ResidentialLookups): PortfolioWork {
  const documentId = id(document._id);
  const property = lookups.properties.get(id(document.propertyId));
  const known = DOCUMENT_STATUS[str(document.status)];
  const type = str(document.type) || str(document.category);
  return {
    ...RESIDENTIAL_BASE,
    legacyRef: legacyRefs.document(documentId),
    key: `residential:document:${documentId}`,
    id: documentId,
    href: "/dashboard/leases/documents",
    workKind: "document",
    title: str(document.name) || "—",
    category: type ? humanize(type) : null,
    propertyName: str(property?.name) || null,
    spaceLabel: document.unitId ? unitLabel(property, document.unitId) : null,
    partyName: document.tenantId ? tenantDisplayName(lookups.tenants.get(id(document.tenantId))) : null,
    date: iso(document.expiresAt),
    priority: null,
    costCents: null,
    status: known?.status ?? "open",
    statusDetail: known?.label ?? (str(document.status) ? humanize(str(document.status)) : null),
  };
}

const APPLICATION_STATUS: Record<string, { status: PortfolioWork["status"]; label: Label }> = {
  submitted: { status: "open", label: { fr: "Soumise", en: "Submitted" } },
  under_review: { status: "open", label: { fr: "En examen", en: "Under review" } },
  screening_in_progress: { status: "open", label: { fr: "Vérification en cours", en: "Screening in progress" } },
  approved: { status: "done", label: { fr: "Approuvée", en: "Approved" } },
  rejected: { status: "closed", label: { fr: "Refusée", en: "Rejected" } },
  withdrawn: { status: "closed", label: { fr: "Retirée", en: "Withdrawn" } },
};

const APPLICATION_SOURCE: Record<string, Label> = {
  public_checkout: { fr: "Vitrine publique", en: "Public listing" },
  dashboard: { fr: "Tableau de bord", en: "Dashboard" },
};

/**
 * Candidature d'origine. Seuls le nom, l'immeuble, le logement, la date et l'état sont lus : jamais le courriel, le
 * téléphone, la date de naissance, le revenu, les références ni les documents du candidat. Un brouillon n'est pas une
 * candidature reçue : le serveur ne le charge pas.
 */
export function residentialApplication(application: Doc, lookups: ResidentialLookups): PortfolioWork {
  const applicationId = id(application._id);
  const property = lookups.properties.get(id(application.propertyId));
  const info = (application.personalInfo ?? {}) as Doc;
  const name = [str(info.firstName), str(info.lastName)].filter(Boolean).join(" ");
  const known = APPLICATION_STATUS[str(application.status)];
  return {
    ...RESIDENTIAL_BASE,
    legacyRef: null,
    key: `residential:application:${applicationId}`,
    id: applicationId,
    href: `/dashboard/applications`,
    workKind: "application",
    title: name || "—",
    category: APPLICATION_SOURCE[str(application.source)] ?? null,
    propertyName: str(property?.name) || null,
    spaceLabel: application.unitId ? unitLabel(property, application.unitId) : null,
    partyName: null,
    date: iso(application.createdAt),
    priority: null,
    costCents: null,
    status: known?.status ?? "open",
    statusDetail: known?.label ?? (str(application.status) ? humanize(str(application.status)) : null),
  };
}

// ---------------------------------------------------------------------------------------------
// Secteurs du moteur (montants déjà en cents)

export type SectorLookups = {
  sector: PropertySector;
  organizationId: string;
  organizationName: string;
  profile: SectorProfile;
  properties: Map<string, Doc>;
  spaces: Map<string, Doc>;
  parties: Map<string, Doc>;
};

function sectorBase(lookups: SectorLookups, entityId: string, tab: string, legacyRef?: unknown): Omit<Base, "key" | "id"> & { key: string; id: string } {
  return {
    legacyRef: typeof legacyRef === "string" && legacyRef ? legacyRef : null,
    key: `${lookups.sector}:${lookups.organizationId}:${entityId}`,
    id: entityId,
    source: "sector",
    sector: lookups.sector,
    organizationId: lookups.organizationId,
    organizationName: lookups.organizationName,
    href: `/dashboard/sectors/${lookups.sector}?tab=${tab}`,
  };
}

export function sectorProperty(property: Doc, spaces: Doc[], agreements: Doc[], lookups: SectorLookups, now: Date): PortfolioProperty {
  const propertyId = id(property._id);
  const occupyingStatuses = lookups.profile.agreementStatuses.filter((status) => status.occupying).map((status) => status.id);
  const today = startOfDayMs(now);
  const inPlace = agreements.filter((agreement) => {
    if (!occupyingStatuses.includes(str(agreement.status))) return false;
    const start = agreement.startDate ? startOfDayMs(new Date(agreement.startDate as string | Date)) : null;
    const end = agreement.endDate ? startOfDayMs(new Date(agreement.endDate as string | Date)) : null;
    return (start === null || start <= today) && (end === null || end > today);
  });
  const address = (property.address ?? {}) as Doc;
  const occupiedSpaceIds = new Set(inPlace.map((agreement) => id(agreement.spaceId)));
  return {
    ...sectorBase(lookups, propertyId, "properties", property.legacyRef),
    name: str(property.name) || "—",
    address: joinAddress([address.street, address.city, address.province]),
    kind: null,
    spaces: spaces.length,
    occupiedSpaces: spaces.filter((space) => occupiedSpaceIds.has(id(space._id))).length,
    inPlaceMonthlyCents: inPlace.reduce((total, agreement) => total + monthlyEquivalentCents(num(agreement.rateCents), (str(agreement.ratePeriod) || "month") as RatePeriod), 0),
    status: property.status === "archived" ? "archived" : "active",
  };
}

function sectorAgreementStatus(profile: SectorProfile, status: string, startDate: unknown, endDate: unknown, now: Date): PortfolioAgreement["status"] {
  const def = profile.agreementStatuses.find((candidate) => candidate.id === status);
  if (def?.terminal) return "ended";
  if (!def?.occupying) return "pending";
  const today = startOfDayMs(now);
  const start = startDate ? startOfDayMs(new Date(startDate as string | Date)) : null;
  const end = endDate ? startOfDayMs(new Date(endDate as string | Date)) : null;
  if (end !== null && end <= today) return "ended";
  if (start !== null && start > today) return "pending";
  return "active";
}

export function sectorAgreement(agreement: Doc, lookups: SectorLookups, now: Date): PortfolioAgreement {
  const agreementId = id(agreement._id);
  const status = str(agreement.status);
  const property = lookups.properties.get(id(agreement.propertyId));
  const space = lookups.spaces.get(id(agreement.spaceId));
  const period = str(agreement.ratePeriod) as RatePeriod;
  return {
    ...sectorBase(lookups, agreementId, "agreements", agreement.legacyRef),
    partyName: str(agreement.partyName) || str(lookups.parties.get(id(agreement.partyId))?.name) || "—",
    propertyName: str(property?.name) || "—",
    spaceLabel: str(space?.code) || "—",
    type: labelOf(lookups.profile.agreementTypes, str(agreement.agreementType)),
    statusDetail: lookups.profile.agreementStatuses.find((candidate) => candidate.id === status)?.label ?? humanize(status),
    startDate: iso(agreement.startDate),
    endDate: iso(agreement.endDate),
    rateCents: num(agreement.rateCents),
    ratePeriod: period || lookups.profile.defaultRatePeriod,
    status: sectorAgreementStatus(lookups.profile, status, agreement.startDate, agreement.endDate, now),
  };
}

export function sectorOccupants(parties: Doc[], agreements: Doc[], lookups: SectorLookups, now: Date): PortfolioOccupant[] {
  return parties.map((party) => {
    const partyId = id(party._id);
    const own = agreements.filter((agreement) => id(agreement.partyId) === partyId);
    const active = own.filter((agreement) => sectorAgreementStatus(lookups.profile, str(agreement.status), agreement.startDate, agreement.endDate, now) === "active");
    const reference = active[0] ?? own[0];
    const property = reference ? lookups.properties.get(id(reference.propertyId)) : undefined;
    const space = reference ? lookups.spaces.get(id(reference.spaceId)) : undefined;
    return {
      ...sectorBase(lookups, partyId, "parties", party.legacyRef),
      name: str(party.name) || "—",
      email: str(party.email) || null,
      phone: str(party.phone) || null,
      role: labelOf(lookups.profile.partyKinds, str(party.kind)),
      propertyName: str(property?.name) || null,
      spaceLabel: str(space?.code) || null,
      activeAgreements: active.length,
      status: party.status === "archived" ? "former" : "active",
    };
  });
}

export function sectorCharge(charge: Doc, lookups: SectorLookups, now: Date): PortfolioCharge {
  const chargeId = id(charge._id);
  const amount = num(charge.amountCents);
  const paid = num(charge.paidCents);
  const due = iso(charge.dueDate);
  let status: PortfolioCharge["status"];
  if (charge.status === "void") status = "void";
  else if (charge.status === "paid" || (amount > 0 && paid >= amount)) status = "paid";
  else status = due !== null && startOfDayMs(new Date(due)) < startOfDayMs(now) ? "overdue" : "open";
  const property = lookups.properties.get(id(charge.propertyId));
  return {
    ...sectorBase(lookups, chargeId, "charges", charge.reference),
    title: str(charge.description) || str(charge.reference) || chargeId,
    kind: labelOf(lookups.profile.chargeKinds, str(charge.kind)),
    partyName: str(lookups.parties.get(id(charge.partyId))?.name) || null,
    propertyName: str(property?.name) || null,
    dueDate: due,
    amountCents: amount,
    paidCents: paid,
    status,
  };
}

/** Enregistrements du moteur qui alimentent les vues d'entretien, d'inspections et de documents. */
const WORK_RECORD_KINDS: Record<string, PortfolioWorkKind> = {
  work_order: "maintenance",
  inspection: "inspection",
  document: "document",
  application: "application",
  waitlist_entry: "application",
  inquiry: "application",
};

/** État simplifié de chaque état du moteur ; un état inconnu reste « à suivre » (rien ne disparaît). */
const WORK_STATUS_GROUP: Record<string, Record<string, PortfolioWork["status"]>> = {
  work_order: { open: "open", in_progress: "open", done: "done", cancelled: "closed" },
  inspection: { scheduled: "open", needs_action: "open", failed: "open", passed: "done" },
  document: { valid: "open", expired: "closed", archived: "closed" },
  application: { submitted: "open", waitlisted: "open", accepted: "done", rejected: "closed", withdrawn: "closed" },
  waitlist_entry: { waiting: "open", offered: "open", admitted: "done", declined: "closed" },
  inquiry: { new: "open", converted: "done", lost: "closed" },
};

export function isWorkRecordKind(kind: string): boolean {
  return Object.prototype.hasOwnProperty.call(WORK_RECORD_KINDS, kind);
}

export function sectorWorkRow(record: Doc, lookups: SectorLookups): PortfolioWork | null {
  const kind = str(record.kind);
  if (!isWorkRecordKind(kind)) return null;
  const definition = lookups.profile.records.find((candidate) => candidate.kind === kind);
  // Un secteur dont le profil n'offre pas ce genre d'enregistrement ne le montre pas (même si une ligne existait).
  if (!definition) return null;
  const data = (record.data ?? {}) as Doc;
  const recordId = id(record._id);
  const state = str(record.status);
  const documentType = kind === "document" ? str(data.documentType) : "";
  const cost = kind === "work_order" && typeof data.costCents === "number" && Number.isFinite(data.costCents) ? Math.round(data.costCents) : null;
  const priority = str(data.priority);
  return {
    ...sectorBase(lookups, recordId, "records", record.legacyRef),
    workKind: WORK_RECORD_KINDS[kind],
    title: str(record.title) || "—",
    // Document : son type ; candidature : le genre de demande du secteur (demande d'admission, liste d'attente, réservation).
    category: documentType ? plain(documentType) : WORK_RECORD_KINDS[kind] === "application" ? definition.label : null,
    propertyName: str(lookups.properties.get(id(record.propertyId))?.name) || null,
    spaceLabel: str(lookups.spaces.get(id(record.spaceId))?.code) || null,
    partyName: str(lookups.parties.get(id(record.partyId))?.name) || null,
    date: iso(record.sortDate) ?? iso(data[definition.dateField ?? ""]),
    priority: kind === "work_order" && (priority === "low" || priority === "normal" || priority === "high" || priority === "urgent") ? priority : null,
    costCents: cost,
    status: WORK_STATUS_GROUP[kind]?.[state] ?? "open",
    statusDetail: state ? labelOf(definition.statuses, state) : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Recherche, filtre, tri, pagination

export type PortfolioFilter = {
  sector?: string | null;
  q?: string | null;
  status?: string | null;
  limit: number;
  offset: number;
};

const SEARCH_FIELDS: Record<PortfolioView, readonly string[]> = {
  properties: ["name", "address", "organizationName"],
  occupants: ["name", "email", "phone", "propertyName", "spaceLabel", "organizationName"],
  agreements: ["partyName", "propertyName", "spaceLabel", "organizationName"],
  charges: ["title", "partyName", "propertyName", "organizationName"],
  maintenance: ["title", "propertyName", "spaceLabel", "partyName", "organizationName"],
  inspections: ["title", "propertyName", "spaceLabel", "partyName", "organizationName"],
  documents: ["title", "propertyName", "spaceLabel", "partyName", "organizationName"],
  applications: ["title", "propertyName", "spaceLabel", "organizationName"],
};

function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function haystack(view: PortfolioView, row: Record<string, unknown>): string {
  return normalizeText(SEARCH_FIELDS[view].map((field) => (typeof row[field] === "string" ? (row[field] as string) : "")).join(" "));
}

const STATUS_RANK: Record<string, number> = { overdue: 0, open: 1, active: 0, pending: 1, former: 2, ended: 2, paid: 2, done: 2, void: 3, archived: 3, closed: 3 };

function compare<V extends PortfolioView>(view: V, a: PortfolioRowByView[V], b: PortfolioRowByView[V]): number {
  const text = (left: string, right: string) => left.localeCompare(right, "fr", { sensitivity: "base" });
  switch (view) {
    case "agreements": {
      const left = a as PortfolioAgreement;
      const right = b as PortfolioAgreement;
      return (STATUS_RANK[left.status] ?? 9) - (STATUS_RANK[right.status] ?? 9) || (right.startDate ?? "").localeCompare(left.startDate ?? "") || text(left.partyName, right.partyName);
    }
    case "charges": {
      const left = a as PortfolioCharge;
      const right = b as PortfolioCharge;
      return (STATUS_RANK[left.status] ?? 9) - (STATUS_RANK[right.status] ?? 9) || (left.dueDate ?? "9999").localeCompare(right.dueDate ?? "9999") || text(left.title, right.title);
    }
    case "applications": {
      // À décider d'abord, puis la plus récente en premier (sans date en dernier).
      const left = a as PortfolioWork;
      const right = b as PortfolioWork;
      return (STATUS_RANK[left.status] ?? 9) - (STATUS_RANK[right.status] ?? 9) || (right.date ?? "").localeCompare(left.date ?? "") || text(left.title, right.title);
    }
    case "maintenance":
    case "inspections":
    case "documents": {
      // À suivre d'abord ; maintenance et inspections : le plus proche d'abord ; documents : l'expiration la plus proche d'abord (sans date en dernier).
      const left = a as PortfolioWork;
      const right = b as PortfolioWork;
      return (STATUS_RANK[left.status] ?? 9) - (STATUS_RANK[right.status] ?? 9) || (left.date ?? "9999").localeCompare(right.date ?? "9999") || text(left.title, right.title);
    }
    case "occupants": {
      const left = a as PortfolioOccupant;
      const right = b as PortfolioOccupant;
      return (STATUS_RANK[left.status] ?? 9) - (STATUS_RANK[right.status] ?? 9) || text(left.name, right.name);
    }
    default: {
      const left = a as PortfolioProperty;
      const right = b as PortfolioProperty;
      return (STATUS_RANK[left.status] ?? 9) - (STATUS_RANK[right.status] ?? 9) || text(left.name, right.name);
    }
  }
}

export type PortfolioPage<V extends PortfolioView> = {
  items: PortfolioRowByView[V][];
  total: number;
  /** Nombre de lignes par secteur, après recherche et statut mais avant le filtre de secteur (pour les pastilles). */
  bySector: Array<{ sector: PropertySector; count: number }>;
};

export const MAX_PORTFOLIO_LIMIT = 200;
export const DEFAULT_PORTFOLIO_LIMIT = 50;

export function parsePortfolioFilter(params: URLSearchParams): PortfolioFilter {
  const limitRaw = Number.parseInt(params.get("limit") ?? "", 10);
  const offsetRaw = Number.parseInt(params.get("offset") ?? "", 10);
  const q = (params.get("q") ?? "").trim().slice(0, 100);
  const sector = (params.get("sector") ?? "").trim();
  const status = (params.get("status") ?? "").trim();
  return {
    sector: sector || null,
    q: q || null,
    status: status || null,
    limit: Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), MAX_PORTFOLIO_LIMIT) : DEFAULT_PORTFOLIO_LIMIT,
    offset: Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0,
  };
}

export function queryPortfolio<V extends PortfolioView>(view: V, rows: readonly PortfolioRowByView[V][], filter: PortfolioFilter): PortfolioPage<V> {
  const needle = filter.q ? normalizeText(filter.q) : "";
  const matching = rows.filter((row) => {
    if (filter.status && (row as { status: string }).status !== filter.status) return false;
    return !needle || haystack(view, row as unknown as Record<string, unknown>).includes(needle);
  });
  const counts = new Map<PropertySector, number>();
  for (const row of matching) counts.set(row.sector, (counts.get(row.sector) ?? 0) + 1);
  const selected = filter.sector ? matching.filter((row) => row.sector === filter.sector) : matching;
  const sorted = [...selected].sort((a, b) => compare(view, a, b));
  return {
    items: sorted.slice(filter.offset, filter.offset + filter.limit),
    total: sorted.length,
    bySector: [...counts.entries()].map(([sector, count]) => ({ sector, count })).sort((a, b) => b.count - a.count || a.sector.localeCompare(b.sector)),
  };
}
