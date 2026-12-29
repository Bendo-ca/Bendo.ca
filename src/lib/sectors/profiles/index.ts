import { PROPERTY_SECTORS, isPropertySector, type PropertySector } from "@/lib/platform/catalog";
import { residentialEngineEnabled } from "@/lib/platform/residential-engine";
import type { Label, SectorProfile } from "../types";
import { commercialProfile } from "./commercial";
import { condominiumsProfile } from "./condominiums";
import { hospitalityProfile } from "./hospitality";
import { industrialProfile } from "./industrial";
import { residentialProfile } from "./residential";
import { selfStorageProfile } from "./self-storage";
import { seniorLivingProfile } from "./senior-living";
import { studentHousingProfile } from "./student-housing";

/**
 * Les profils décrivent chaque secteur : vocabulaire, types d'espaces, champs, statuts, enregistrements et actions.
 * Le secteur résidentiel garde ses écrans et modèles d'origine. Son profil existe (voir `residential.ts`) mais ne
 * s'active que si `RESIDENTIAL_ENGINE_ENABLED` est allumé : éteint, `getSectorProfile("residential")` ne renvoie rien.
 */
const PROFILES: Partial<Record<PropertySector, SectorProfile>> = {
  commercial: commercialProfile,
  condominiums: condominiumsProfile,
  self_storage: selfStorageProfile,
  industrial: industrialProfile,
  student_housing: studentHousingProfile,
  senior_living: seniorLivingProfile,
  hospitality: hospitalityProfile,
};

export function getSectorProfile(sector: string): SectorProfile | undefined {
  if (!isPropertySector(sector)) return undefined;
  if (sector === "residential") return residentialEngineEnabled() ? residentialProfile : undefined;
  return PROFILES[sector];
}

/** Secteurs toujours gérés par le moteur (tous sauf le résidentiel, que l'interrupteur active à part). */
export const ENGINE_SECTORS: readonly PropertySector[] = PROPERTY_SECTORS.filter((sector) => PROFILES[sector]);

export const SECTOR_NAMES: Record<PropertySector, Label> = {
  residential: residentialProfile.name,
  commercial: commercialProfile.name,
  senior_living: seniorLivingProfile.name,
  student_housing: studentHousingProfile.name,
  condominiums: condominiumsProfile.name,
  industrial: industrialProfile.name,
  self_storage: selfStorageProfile.name,
  hospitality: hospitalityProfile.name,
};

export function agreementStatusIds(profile: SectorProfile) {
  return profile.agreementStatuses.map((status) => status.id);
}

export function occupyingStatusIds(profile: SectorProfile) {
  return profile.agreementStatuses.filter((status) => status.occupying).map((status) => status.id);
}
