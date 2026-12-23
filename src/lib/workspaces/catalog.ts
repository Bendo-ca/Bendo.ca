/**
 * Canonical sector and module identifiers. These identifiers are persisted and
 * used for authorization; display labels are deliberately kept out of records.
 */
export const PROPERTY_SECTORS = [
  "residential",
  "commercial",
  "senior_living",
  "student_housing",
  "condominiums",
  "industrial",
  "self_storage",
  "hospitality",
] as const;

export type PropertySector = (typeof PROPERTY_SECTORS)[number];

export const SECTOR_DETAILS: Record<
  PropertySector,
  { label: string; description: string }
> = {
  residential: { label: "Residential", description: "Homes, apartments and residential leasing." },
  commercial: { label: "Commercial", description: "Office, retail and commercial spaces." },
  senior_living: { label: "Senior Living", description: "Residences and non-clinical resident services." },
  student_housing: { label: "Student Housing", description: "Beds, rooms and academic-period operations." },
  condominiums: { label: "Condominiums", description: "Associations, owners and condominium operations." },
  industrial: { label: "Industrial", description: "Warehouses, facilities and industrial leasing." },
  self_storage: { label: "Self-Storage", description: "Storage facilities, units and customer agreements." },
  hospitality: { label: "Hospitality", description: "Rooms, reservations and guest operations." },
};

export const CORE_MODULES = [
  "portfolio_management",
  "space_management",
  "occupancy",
  "financial_management",
  "payments",
  "documents",
  "maintenance",
  "inspections",
  "communications",
  "reporting",
] as const;

export type CoreModule = (typeof CORE_MODULES)[number];

export function isPropertySector(value: unknown): value is PropertySector {
  return typeof value === "string" && (PROPERTY_SECTORS as readonly string[]).includes(value);
}

export function uniqueSectors(values: unknown): PropertySector[] {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter(isPropertySector))];
}

