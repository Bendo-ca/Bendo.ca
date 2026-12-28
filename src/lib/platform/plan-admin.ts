/**
 * Validation du changement d'abonnement d'une organisation (écran d'administration et action `set-plan`).
 * Fonction pure : le même contrôle sert aux deux points d'entrée pour qu'ils ne divergent jamais.
 */
import { isPropertySector, type PropertySector } from "./catalog";
import { DEFAULT_PLAN, PLAN_TIERS, isPlanTier, maxSectorsFor, sectorWithinPlan, type PlanTier } from "./plans";

export const MAX_EXTRA_SECTOR_SLOTS = 7;
const OBJECT_ID = /^[a-f\d]{24}$/i;

export type PlanUpdateInput = { organizationId: string; plan: PlanTier; extraSectorSlots?: number };
export type PlanUpdateParse = { ok: true; value: PlanUpdateInput } | { ok: false; message: string };

export function isObjectIdString(value: unknown): value is string {
  return typeof value === "string" && OBJECT_ID.test(value);
}

export function parsePlanUpdate(organizationId: unknown, plan: unknown, extraSectorSlots: unknown): PlanUpdateParse {
  if (!isObjectIdString(organizationId) || !isPlanTier(plan)) {
    return { ok: false, message: `Provide an organization and a plan (${PLAN_TIERS.join(", ")})` };
  }
  if (extraSectorSlots === undefined || extraSectorSlots === null) return { ok: true, value: { organizationId, plan } };
  if (typeof extraSectorSlots !== "number" || !Number.isInteger(extraSectorSlots) || extraSectorSlots < 0 || extraSectorSlots > MAX_EXTRA_SECTOR_SLOTS) {
    return { ok: false, message: `extraSectorSlots must be between 0 and ${MAX_EXTRA_SECTOR_SLOTS}` };
  }
  return { ok: true, value: { organizationId, plan, extraSectorSlots } };
}

type OrganizationLike = { _id: unknown; name?: string; plan?: unknown; extraSectorSlots?: number; enabledSectors?: readonly string[] };

/** Ce que l'écran d'administration montre d'une organisation : abonnement, secteurs ouverts et lesquels sont utilisables. */
export function describeOrganizationPlan(organization: OrganizationLike) {
  const plan: PlanTier = isPlanTier(organization.plan) ? organization.plan : DEFAULT_PLAN;
  const extraSectorSlots = Number.isInteger(organization.extraSectorSlots) ? Math.max(0, organization.extraSectorSlots as number) : 0;
  const enabledSectors = (organization.enabledSectors ?? []).filter((sector): sector is PropertySector => isPropertySector(sector));
  const sectorLimit = maxSectorsFor(plan, extraSectorSlots);
  return {
    organizationId: String(organization._id),
    name: organization.name ?? "",
    plan,
    extraSectorSlots,
    sectorLimit,
    enabledSectors,
    usableSectors: enabledSectors.filter((sector) => sectorWithinPlan(plan, extraSectorSlots, enabledSectors, sector)),
  };
}
