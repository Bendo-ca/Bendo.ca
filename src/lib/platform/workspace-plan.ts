import { MODULE_CATALOG, PROPERTY_SECTORS, type ModuleId, type PropertySector } from "./catalog";
import { SECTOR_MODULE } from "./access";
import { canAddSector, type PlanTier } from "./plans";

/** Modules communs à tous les secteurs (portefeuille, espaces, finances, etc.) : jamais un module propre à un secteur. */
export function coreModuleIds(): ModuleId[] {
  return MODULE_CATALOG
    .filter((module) => module.availability === "available" && module.sectors.length === PROPERTY_SECTORS.length)
    .map((module) => module.id);
}

/** Modules et provenance du droit d'accès à ouvrir pour un ensemble de secteurs. Un module encore expérimental reste étiqueté comme tel. */
export function entitlementsForSectors(sectors: readonly PropertySector[]): { moduleId: ModuleId; source: "manual" | "experimental" }[] {
  const entries: { moduleId: ModuleId; source: "manual" | "experimental" }[] = coreModuleIds().map((moduleId) => ({ moduleId, source: "manual" }));
  for (const sector of sectors) {
    const moduleId = SECTOR_MODULE[sector];
    const definition = MODULE_CATALOG.find((module) => module.id === moduleId);
    if (!definition) continue;
    entries.push({ moduleId, source: definition.availability === "experimental" ? "experimental" : "manual" });
  }
  return entries;
}

export type WorkspaceSectorCheck = { ok: true } | { ok: false; reason: "no_sector" | "sector_not_in_plan" | "already_enabled" };

/** Vérifie qu'on peut ouvrir ces secteurs de plus, selon l'abonnement et ce qui est déjà ouvert. */
export function checkSectorsToAdd(
  plan: PlanTier,
  alreadyEnabled: readonly PropertySector[],
  toAdd: readonly PropertySector[],
  extraSectorSlots = 0,
): WorkspaceSectorCheck {
  if (toAdd.length === 0) return { ok: false, reason: "no_sector" };
  if (toAdd.some((sector) => alreadyEnabled.includes(sector))) return { ok: false, reason: "already_enabled" };
  // canAddSector est la règle de référence : on la rejoue pour chaque ajout, en comptant ceux déjà acceptés.
  const enabled = [...alreadyEnabled];
  for (const sector of toAdd) {
    if (!canAddSector(plan, extraSectorSlots, enabled, sector)) return { ok: false, reason: "sector_not_in_plan" };
    enabled.push(sector);
  }
  return { ok: true };
}
