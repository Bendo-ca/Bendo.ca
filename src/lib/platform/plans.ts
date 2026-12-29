/**
 * Abonnements Bendo (Essentiel, Professionnel, Entreprise) et ce que chacun donne.
 *
 * Ce fichier décrit les droits, pas les prix (voir membershipPlans.ts pour l'affichage public).
 * Le secteur d'activité décide quels outils sont pertinents ; l'abonnement décide leur niveau.
 * Les paiements ne sont pas encore branchés : le plan d'une organisation est défini à la main
 * (champ `plan` de l'organisation) tant que la facturation vérifiée n'existe pas.
 */
import type { PropertySector } from "./catalog";

export const PLAN_TIERS = ["essential", "professional", "enterprise"] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];

export const DEFAULT_PLAN: PlanTier = "essential";

export function isPlanTier(value: unknown): value is PlanTier {
  return typeof value === "string" && (PLAN_TIERS as readonly string[]).includes(value);
}

export type FeatureLevel = "none" | "basic" | "standard" | "advanced";

/** Fonctions dont le niveau dépend de l'abonnement. */
export const PLAN_FEATURES = [
  "accounting",
  "workflow_automation",
  "ai",
  "esg",
  "multi_entity_consolidation",
  "advanced_forecasting",
  "developer_api",
] as const;
export type PlanFeature = (typeof PLAN_FEATURES)[number];

const FEATURE_LEVELS: Record<PlanTier, Record<PlanFeature, FeatureLevel>> = {
  essential: {
    accounting: "basic",
    workflow_automation: "none",
    ai: "none",
    esg: "none",
    multi_entity_consolidation: "none",
    advanced_forecasting: "none",
    developer_api: "none",
  },
  professional: {
    accounting: "standard",
    workflow_automation: "standard",
    ai: "standard",
    esg: "standard",
    multi_entity_consolidation: "none",
    advanced_forecasting: "none",
    developer_api: "none",
  },
  enterprise: {
    accounting: "advanced",
    workflow_automation: "advanced",
    ai: "advanced",
    esg: "advanced",
    multi_entity_consolidation: "advanced",
    advanced_forecasting: "advanced",
    developer_api: "advanced",
  },
};

const LEVEL_RANK: Record<FeatureLevel, number> = { none: 0, basic: 1, standard: 2, advanced: 3 };

export function featureLevel(plan: PlanTier, feature: PlanFeature): FeatureLevel {
  return FEATURE_LEVELS[plan][feature];
}

/** Vrai si le plan atteint au moins `minimum` pour cette fonction. Un plan inconnu n'ouvre rien. */
export function planAllows(plan: unknown, feature: PlanFeature, minimum: Exclude<FeatureLevel, "none"> = "basic"): boolean {
  if (!isPlanTier(plan)) return false;
  return LEVEL_RANK[featureLevel(plan, feature)] >= LEVEL_RANK[minimum];
}

/**
 * Secteurs inclus d'office : ils ne prennent aucune place dans l'abonnement.
 * Le résidentiel est le point de départ de chaque propriétaire ; les autres secteurs s'y ajoutent.
 */
export const INCLUDED_SECTORS: readonly PropertySector[] = ["residential"];

export function isIncludedSector(sector: PropertySector): boolean {
  return INCLUDED_SECTORS.includes(sector);
}

/** Les secteurs qui comptent dans la limite de l'abonnement (tous sauf ceux inclus d'office). */
export function countedSectors(enabled: readonly PropertySector[]): PropertySector[] {
  return enabled.filter((sector) => !isIncludedSector(sector));
}

/**
 * Nombre de secteurs (hors résidentiel, inclus d'office) qu'une organisation peut exploiter.
 * Essentiel : un secteur, plus les secteurs supplémentaires achetés (« configurable »).
 * Professionnel et Entreprise : tous les secteurs.
 */
export function maxSectorsFor(plan: unknown, extraSectorSlots = 0, totalSectors = 8): number {
  if (!isPlanTier(plan)) return 0;
  if (plan !== "essential") return totalSectors;
  const extra = Number.isSafeInteger(extraSectorSlots) && extraSectorSlots > 0 ? extraSectorSlots : 0;
  return Math.min(totalSectors, 1 + extra);
}

/** Peut-on ajouter `sector` à une organisation qui exploite déjà `enabled` ? */
export function canAddSector(
  plan: unknown,
  extraSectorSlots: number,
  enabled: readonly PropertySector[],
  sector: PropertySector,
): boolean {
  if (enabled.includes(sector)) return true;
  if (isIncludedSector(sector)) return true;
  return countedSectors(enabled).length + 1 <= maxSectorsFor(plan, extraSectorSlots);
}

/**
 * Un secteur est utilisable seulement s'il fait partie des N premiers secteurs activés, N étant la limite du plan
 * (le résidentiel, inclus d'office, ne compte pas et reste toujours utilisable une fois ouvert).
 * Après une rétrogradation, les secteurs au-delà de la limite se ferment sans rien supprimer.
 */
export function sectorWithinPlan(
  plan: unknown,
  extraSectorSlots: number,
  enabled: readonly PropertySector[],
  sector: PropertySector,
): boolean {
  if (!enabled.includes(sector)) return false;
  if (isIncludedSector(sector)) return isPlanTier(plan);
  const index = countedSectors(enabled).indexOf(sector);
  return index >= 0 && index < maxSectorsFor(plan, extraSectorSlots);
}
