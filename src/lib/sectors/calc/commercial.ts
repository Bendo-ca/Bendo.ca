/** Calculs des baux commerciaux : loyer au pied carré, indexation, charges communes (CAM), loyer au pourcentage, valeur. */
import { daysBetween, startOfUtcDay } from "./common";

/** Nombre d'anniversaires complets de `start` atteints à `asOf`. */
export function fullYearsBetween(start: Date, asOf: Date): number {
  const a = startOfUtcDay(start);
  const b = startOfUtcDay(asOf);
  if (b < a) return 0;
  let years = b.getUTCFullYear() - a.getUTCFullYear();
  const beforeAnniversary =
    b.getUTCMonth() < a.getUTCMonth() || (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate());
  if (beforeAnniversary) years -= 1;
  return Math.max(0, years);
}

/** Loyer annuel au pied carré après indexation composée (une fois par anniversaire du début d'indexation). */
export function escalatedRentPsfCents(basePsfYearCents: number, escalationPercent: number, escalationStart: Date, asOf: Date): number {
  const steps = fullYearsBetween(escalationStart, asOf);
  return Math.round(basePsfYearCents * Math.pow(1 + escalationPercent / 100, steps));
}

export function monthlyBaseRentCents(areaSqft: number, psfYearCents: number): number {
  return Math.round((areaSqft * psfYearCents) / 12);
}

export function proRataShare(areaSqft: number, buildingAreaSqft: number): number {
  if (!(buildingAreaSqft > 0) || !(areaSqft > 0)) return 0;
  return Math.min(1, areaSqft / buildingAreaSqft);
}

export type CamTenant = {
  agreementId: string;
  areaSqft: number;
  /** Mois d'occupation dans l'année de rapprochement, de 0 à 12. */
  monthsOccupied: number;
  estimatesPaidCents: number;
  /** Plafond de la contribution annuelle, s'il y en a un au bail. */
  capCents?: number;
};

/**
 * Rapprochement annuel des charges communes : chaque locataire doit sa part au prorata de sa surface et de ses mois
 * d'occupation, plafonnée au bail ; le solde est comparé aux acomptes versés (positif = le locataire doit).
 * Ce qui n'est pas récupéré (vacance, plafonds) reste à la charge du propriétaire.
 */
export function camReconciliation(input: { recoverableExpensesCents: number; buildingAreaSqft: number; tenants: readonly CamTenant[] }) {
  const rows = input.tenants.map((tenant) => {
    const share = proRataShare(tenant.areaSqft, input.buildingAreaSqft);
    const months = Math.min(12, Math.max(0, tenant.monthsOccupied));
    const uncapped = Math.round(input.recoverableExpensesCents * share * (months / 12));
    const owed = tenant.capCents !== undefined ? Math.min(uncapped, Math.max(0, tenant.capCents)) : uncapped;
    return {
      agreementId: tenant.agreementId,
      sharePct: Math.round(share * 10_000) / 100,
      uncappedCents: uncapped,
      owedCents: owed,
      estimatesPaidCents: tenant.estimatesPaidCents,
      balanceCents: owed - tenant.estimatesPaidCents,
      capped: owed < uncapped,
    };
  });
  const totalOwed = rows.reduce((sum, row) => sum + row.owedCents, 0);
  return {
    rows,
    totalOwedCents: totalOwed,
    unrecoveredCents: Math.max(0, input.recoverableExpensesCents - totalOwed),
    recoveryRatePct: input.recoverableExpensesCents > 0 ? Math.round((totalOwed / input.recoverableExpensesCents) * 10_000) / 100 : 0,
  };
}

/** Loyer au pourcentage : part des ventes brutes au-delà du seuil. */
export function percentageRentCents(grossSalesCents: number, breakpointCents: number, ratePercent: number): number {
  return Math.max(0, Math.round(((grossSalesCents - breakpointCents) * ratePercent) / 100));
}

export function netOperatingIncomeCents(revenueCents: number, operatingExpensesCents: number): number {
  return revenueCents - operatingExpensesCents;
}

/** Taux de capitalisation en pourcentage ; 0 si la valeur est inconnue. */
export function capRatePct(noiCents: number, valueCents: number): number {
  return valueCents > 0 ? Math.round((noiCents / valueCents) * 10_000) / 100 : 0;
}

/** Valeur par capitalisation directe. */
export function directCapitalizationValueCents(noiCents: number, capRatePercent: number): number {
  return capRatePercent > 0 ? Math.round(noiCents / (capRatePercent / 100)) : 0;
}

/** Valeur actualisée : flux annuels (année 1..n) + valeur de revente capitalisée sur le dernier flux. */
export function dcfValueCents(input: { cashFlowsCents: readonly number[]; discountRatePercent: number; terminalCapRatePercent?: number }): number {
  const rate = input.discountRatePercent / 100;
  let value = 0;
  input.cashFlowsCents.forEach((flow, index) => {
    value += flow / Math.pow(1 + rate, index + 1);
  });
  const last = input.cashFlowsCents[input.cashFlowsCents.length - 1];
  if (input.terminalCapRatePercent && input.terminalCapRatePercent > 0 && last !== undefined) {
    value += last / (input.terminalCapRatePercent / 100) / Math.pow(1 + rate, input.cashFlowsCents.length);
  }
  return Math.round(value);
}

/** Jours avant une échéance (option, clause de sortie, assurance) ; négatif si dépassée. */
export function daysUntil(asOf: Date, target: Date): number {
  return daysBetween(asOf, target);
}
