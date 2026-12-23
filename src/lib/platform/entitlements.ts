import { MODULE_CATALOG, type ModuleId, type PropertySector } from "./catalog";

export type ModuleAccessInput = {
  moduleId: ModuleId;
  sector: PropertySector;
  organizationEnabledSectors: readonly PropertySector[];
  organizationEnabledModules: readonly ModuleId[];
  countrySupported: boolean;
  userAuthorized: boolean;
  experimentalAccess: boolean;
};

/**
 * One authoritative, fail-closed decision for future sector APIs and services.
 * UI visibility may use this result, but it can never replace calling it server-side.
 */
export function canAccessModule(input: ModuleAccessInput): boolean {
  const definition = MODULE_CATALOG.find((module) => module.id === input.moduleId);
  if (!definition) return false;
  if (!definition.sectors.includes(input.sector)) return false;
  if (!input.organizationEnabledSectors.includes(input.sector)) return false;
  if (!input.organizationEnabledModules.includes(input.moduleId)) return false;
  if (!input.countrySupported || !input.userAuthorized) return false;
  if (definition.availability === "experimental" && !input.experimentalAccess) return false;
  return true;
}

export type EntitlementRecord = {
  moduleId: ModuleId;
  source: "subscription" | "experimental" | "manual";
  enabled: boolean;
  expiresAt?: Date | null;
};

/** Expired or disabled records never grant access. */
export function activeEntitlementFor(
  records: readonly EntitlementRecord[],
  moduleId: ModuleId,
  now: Date = new Date(),
): EntitlementRecord | null {
  return records.find((record) =>
    record.moduleId === moduleId &&
    record.enabled &&
    (!record.expiresAt || record.expiresAt.getTime() > now.getTime()),
  ) ?? null;
}
