/** Stable identifiers persisted by organization and entitlement records. */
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

export const MODULE_IDS = [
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
  "residential_operations",
  "commercial_leasing",
  "student_housing_operations",
  "senior_living_operations",
  "condominium_operations",
  "industrial_operations",
  "self_storage_operations",
  "hospitality_operations",
] as const;

export type ModuleId = (typeof MODULE_IDS)[number];

export type ModuleDefinition = {
  id: ModuleId;
  sectors: readonly PropertySector[];
  availability: "available" | "experimental";
};

const CORE_SECTORS = PROPERTY_SECTORS;

export const MODULE_CATALOG: readonly ModuleDefinition[] = [
  ...(["portfolio_management", "space_management", "occupancy", "financial_management", "payments", "documents", "maintenance", "inspections", "communications", "reporting"] as const).map((id) => ({ id, sectors: CORE_SECTORS, availability: "available" as const })),
  { id: "residential_operations", sectors: ["residential"], availability: "available" },
  { id: "commercial_leasing", sectors: ["commercial"], availability: "experimental" },
  { id: "student_housing_operations", sectors: ["student_housing"], availability: "experimental" },
  { id: "senior_living_operations", sectors: ["senior_living"], availability: "experimental" },
  { id: "condominium_operations", sectors: ["condominiums"], availability: "experimental" },
  { id: "industrial_operations", sectors: ["industrial"], availability: "experimental" },
  { id: "self_storage_operations", sectors: ["self_storage"], availability: "experimental" },
  { id: "hospitality_operations", sectors: ["hospitality"], availability: "experimental" },
];

export function isPropertySector(value: unknown): value is PropertySector {
  return typeof value === "string" && (PROPERTY_SECTORS as readonly string[]).includes(value);
}

export function isModuleId(value: unknown): value is ModuleId {
  return typeof value === "string" && (MODULE_IDS as readonly string[]).includes(value);
}

