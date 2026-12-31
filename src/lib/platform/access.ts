/**
 * Décision d'accès unique, fermée par défaut, pour tous les outils des secteurs.
 *
 * Accès effectif =
 *   membre actif d'une organisation active
 *   + secteur activé pour l'organisation ET autorisé pour la personne
 *   + secteur inclus dans l'abonnement
 *   + module activé ET droit d'abonnement valide
 *   + pays pris en charge
 *   + rôle suffisant pour la zone demandée
 *   + immeuble assigné (si la personne est limitée à certains immeubles)
 *
 * L'affichage du menu peut s'appuyer sur ce résultat, mais ne remplace jamais cet appel côté serveur.
 */
import { MODULE_CATALOG, type ModuleId, type PropertySector } from "./catalog";
import { sectorWithinPlan } from "./plans";

export const SUPPORTED_COUNTRY_CODES: readonly string[] = ["CA"];

/** Rôles à l'intérieur d'une organisation (indépendants du rôle système de la personne). */
export const ORG_ROLES = [
  "org_owner",
  "employee",
  "org_admin",
  "executive",
  "property_manager",
  "accountant",
  "leasing_agent",
  "maintenance_technician",
  "owner_investor",
  "viewer",
] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

/** Zones fonctionnelles d'un secteur. */
export const ACCESS_AREAS = ["assets", "occupancy", "finance", "operations", "reporting", "admin"] as const;
export type AccessArea = (typeof ACCESS_AREAS)[number];

export type AccessLevel = "none" | "read" | "write";

const ROLE_AREAS: Record<OrgRole, Record<AccessArea, AccessLevel>> = {
  employee: { assets: "read", occupancy: "none", finance: "none", operations: "read", reporting: "none", admin: "none" },
  org_owner: { assets: "write", occupancy: "write", finance: "write", operations: "write", reporting: "write", admin: "write" },
  org_admin: { assets: "write", occupancy: "write", finance: "write", operations: "write", reporting: "write", admin: "write" },
  executive: { assets: "read", occupancy: "read", finance: "read", operations: "read", reporting: "read", admin: "none" },
  property_manager: { assets: "write", occupancy: "write", finance: "write", operations: "write", reporting: "read", admin: "none" },
  accountant: { assets: "read", occupancy: "read", finance: "write", operations: "read", reporting: "read", admin: "none" },
  leasing_agent: { assets: "read", occupancy: "write", finance: "read", operations: "read", reporting: "read", admin: "none" },
  maintenance_technician: { assets: "read", occupancy: "none", finance: "none", operations: "write", reporting: "none", admin: "none" },
  owner_investor: { assets: "read", occupancy: "read", finance: "read", operations: "read", reporting: "read", admin: "none" },
  viewer: { assets: "read", occupancy: "read", finance: "none", operations: "read", reporting: "none", admin: "none" },
};

export function isOrgRole(value: unknown): value is OrgRole {
  return typeof value === "string" && (ORG_ROLES as readonly string[]).includes(value);
}

/**
 * Les rôles système « admin » et « manager » (propriétaire) qui créent une organisation en deviennent
 * l'administrateur. Tout rôle inconnu devient « viewer » (lecture seule) plutôt que d'ouvrir un accès.
 */
export function normalizeOrgRole(role: unknown): OrgRole {
  if (isOrgRole(role)) return role;
  if (role === "admin" || role === "manager") return "org_admin";
  return "viewer";
}

export function roleLevel(role: OrgRole, area: AccessArea): AccessLevel {
  return ROLE_AREAS[role][area];
}

export function roleAllows(role: OrgRole, area: AccessArea, needed: Exclude<AccessLevel, "none">): boolean {
  const have = roleLevel(role, area);
  return have === "write" || (have === "read" && needed === "read");
}

/** Module de base requis par zone, en plus du module propre au secteur. */
export const AREA_CORE_MODULE: Record<AccessArea, ModuleId> = {
  assets: "space_management",
  occupancy: "occupancy",
  finance: "financial_management",
  operations: "maintenance",
  reporting: "reporting",
  admin: "portfolio_management",
};

export const SECTOR_MODULE: Record<PropertySector, ModuleId> = {
  residential: "residential_operations",
  commercial: "commercial_leasing",
  senior_living: "senior_living_operations",
  student_housing: "student_housing_operations",
  condominiums: "condominium_operations",
  industrial: "industrial_operations",
  self_storage: "self_storage_operations",
  hospitality: "hospitality_operations",
};

export type AccessDenialReason =
  | "not_member"
  | "member_inactive"
  | "organization_inactive"
  | "sector_not_enabled"
  | "sector_not_allowed"
  | "sector_not_in_plan"
  | "module_unknown"
  | "module_not_enabled"
  | "module_not_entitled"
  | "module_experimental"
  | "country_unsupported"
  | "role_forbidden";

export type SectorAccessInput = {
  sector: PropertySector;
  area: AccessArea;
  level: Exclude<AccessLevel, "none">;
  organization: {
    status: string;
    countryCode: string;
    enabledSectors: readonly PropertySector[];
    enabledModules: readonly ModuleId[];
    plan: unknown;
    extraSectorSlots: number;
  } | null;
  member: { isActive: boolean; role: unknown; allowedSectors: readonly PropertySector[] } | null;
  /** Modules pour lesquels un droit d'abonnement actif existe (non expiré, activé). */
  entitledModules: readonly ModuleId[];
  /** Accès explicite aux modules encore expérimentaux (aucun n'est expérimental une fois le secteur livré). */
  experimentalAccess?: boolean;
  supportedCountries?: readonly string[];
};

export type AccessDecision =
  | { allowed: true; role: OrgRole; modules: readonly ModuleId[] }
  | { allowed: false; reason: AccessDenialReason };

function deny(reason: AccessDenialReason): AccessDecision {
  return { allowed: false, reason };
}

export function decideSectorAccess(input: SectorAccessInput): AccessDecision {
  const { organization, member, sector } = input;
  if (!organization || !member) return deny("not_member");
  if (!member.isActive) return deny("member_inactive");
  if (organization.status !== "active") return deny("organization_inactive");
  if (!organization.enabledSectors.includes(sector)) return deny("sector_not_enabled");
  if (!member.allowedSectors.includes(sector)) return deny("sector_not_allowed");
  if (!sectorWithinPlan(organization.plan, organization.extraSectorSlots, organization.enabledSectors, sector)) {
    return deny("sector_not_in_plan");
  }
  if (!(input.supportedCountries ?? SUPPORTED_COUNTRY_CODES).includes(organization.countryCode)) {
    return deny("country_unsupported");
  }

  const modules = [SECTOR_MODULE[sector], AREA_CORE_MODULE[input.area]];
  for (const moduleId of modules) {
    const definition = MODULE_CATALOG.find((candidate) => candidate.id === moduleId);
    if (!definition || !definition.sectors.includes(sector)) return deny("module_unknown");
    if (!organization.enabledModules.includes(moduleId)) return deny("module_not_enabled");
    if (!input.entitledModules.includes(moduleId)) return deny("module_not_entitled");
    if (definition.availability === "experimental" && !input.experimentalAccess) return deny("module_experimental");
  }

  const role = normalizeOrgRole(member.role);
  if (!roleAllows(role, input.area, input.level)) return deny("role_forbidden");
  return { allowed: true, role, modules };
}

/**
 * Immeubles accessibles à une personne. Liste vide = tous les immeubles de l'organisation.
 * Retourne null quand aucun filtre ne s'applique.
 */
export function propertyScopeFor(assignedPropertyIds: readonly string[] | undefined): readonly string[] | null {
  return assignedPropertyIds && assignedPropertyIds.length > 0 ? assignedPropertyIds : null;
}

export function propertyAllowed(scope: readonly string[] | null, propertyId: string | undefined): boolean {
  if (scope === null) return true;
  return typeof propertyId === "string" && scope.includes(propertyId);
}
