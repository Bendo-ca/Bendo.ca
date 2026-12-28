/** Entreposage libre-service : tarification dynamique, retards de paiement, revenus par pied carré. */
import { daysBetween } from "./common";

export type PricingTier = { minOccupancyPct: number; changePercent: number };

/** Paliers proposés par défaut ; chaque exploitant les ajuste. Ils ne changent jamais le loyer d'un client en place. */
export const DEFAULT_PRICING_TIERS: readonly PricingTier[] = [
  { minOccupancyPct: 95, changePercent: 10 },
  { minOccupancyPct: 90, changePercent: 5 },
  { minOccupancyPct: 80, changePercent: 0 },
  { minOccupancyPct: 70, changePercent: -3 },
  { minOccupancyPct: 0, changePercent: -8 },
];

export function suggestListRateCents(input: {
  currentRateCents: number;
  categoryOccupancyPct: number;
  tiers?: readonly PricingTier[];
  floorCents?: number;
  ceilingCents?: number;
}): number {
  const tiers = [...(input.tiers ?? DEFAULT_PRICING_TIERS)].sort((a, b) => b.minOccupancyPct - a.minOccupancyPct);
  const tier = tiers.find((candidate) => input.categoryOccupancyPct >= candidate.minOccupancyPct) ?? tiers[tiers.length - 1];
  let suggested = Math.round((input.currentRateCents * (1 + (tier?.changePercent ?? 0) / 100)) / 100) * 100; // au dollar près
  if (input.floorCents !== undefined) suggested = Math.max(input.floorCents, suggested);
  if (input.ceilingCents !== undefined) suggested = Math.min(input.ceilingCents, suggested);
  return Math.max(0, suggested);
}

export type DelinquencyPolicy = { reminderDay: number; lateFeeDay: number; suspendAccessDay: number; lienNoticeDay: number; lateFeeCents: number };

/** Étapes proposées par défaut. L'avis de privilège ne crée qu'un brouillon à faire valider (selon la loi applicable). */
export const DEFAULT_DELINQUENCY_POLICY: DelinquencyPolicy = { reminderDay: 1, lateFeeDay: 6, suspendAccessDay: 15, lienNoticeDay: 45, lateFeeCents: 2500 };

export type DelinquencyStage = "current" | "reminder" | "late_fee" | "access_suspended" | "lien_notice";

export function delinquencyStage(daysLate: number, policy: DelinquencyPolicy = DEFAULT_DELINQUENCY_POLICY): DelinquencyStage {
  if (daysLate >= policy.lienNoticeDay) return "lien_notice";
  if (daysLate >= policy.suspendAccessDay) return "access_suspended";
  if (daysLate >= policy.lateFeeDay) return "late_fee";
  if (daysLate >= policy.reminderDay) return "reminder";
  return "current";
}

export function daysLate(dueDate: Date, asOf: Date): number {
  return Math.max(0, daysBetween(dueDate, asOf));
}

/** Revenu par pied carré disponible, annualisé à partir des revenus d'une période de `months` mois. */
export function revenuePerAvailableSqftYearCents(revenueCents: number, availableSqft: number, months: number): number {
  if (!(availableSqft > 0) || !(months > 0)) return 0;
  return Math.round(((revenueCents / months) * 12) / availableSqft);
}

export function delinquencyRatePct(activeCustomers: number, customersWithOverdue: number): number {
  return activeCustomers > 0 ? Math.round((customersWithOverdue / activeCustomers) * 10_000) / 100 : 0;
}
