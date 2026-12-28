/** Copropriété : parts, frais communs, fonds de prévoyance, budget, votes pondérés. Aucune règle légale n'est codée en dur. */
import { splitInstallments } from "./common";

export type UnitShare = { id: string; sharePercent: number };

/** Les quotes-parts doivent totaliser 100 % (tolérance d'un millième de point). */
export function validateShares(units: readonly UnitShare[]) {
  const total = Math.round(units.reduce((sum, unit) => sum + unit.sharePercent, 0) * 1000) / 1000;
  const difference = Math.round((100 - total) * 1000) / 1000;
  return { totalPercent: total, ok: units.length > 0 && Math.abs(difference) <= 0.001, differencePercent: difference };
}

/**
 * Répartit un montant selon les quotes-parts ; la somme des parts est exactement le montant (méthode du plus fort reste).
 * Les égalités se départagent par identifiant pour que le résultat soit toujours le même.
 */
export function allocateByShare(totalCents: number, units: readonly UnitShare[]): Map<string, number> {
  const result = new Map<string, number>();
  const weight = units.reduce((sum, unit) => sum + unit.sharePercent, 0);
  if (!(weight > 0) || !Number.isInteger(totalCents)) return result;
  const rows = units.map((unit) => {
    const exact = (totalCents * unit.sharePercent) / weight;
    const floor = Math.floor(exact);
    return { id: unit.id, floor, remainder: exact - floor };
  });
  let left = totalCents - rows.reduce((sum, row) => sum + row.floor, 0);
  const order = [...rows].sort((a, b) => b.remainder - a.remainder || a.id.localeCompare(b.id));
  for (const row of order) {
    if (left <= 0) break;
    row.floor += 1;
    left -= 1;
  }
  for (const row of rows) result.set(row.id, row.floor);
  return result;
}

/** Frais mensuels de chaque unité : budget d'exploitation + cotisation au fonds, répartis puis divisés en 12 versements exacts. */
export function monthlyFeeSchedule(input: { operatingBudgetCents: number; reserveContributionCents: number; units: readonly UnitShare[] }) {
  const annual = allocateByShare(input.operatingBudgetCents + input.reserveContributionCents, input.units);
  const schedule = new Map<string, number[]>();
  for (const [id, amount] of annual) schedule.set(id, splitInstallments(amount, 12));
  return { annualByUnit: annual, monthlyByUnit: schedule };
}

export type ReserveYear = { year: number; startBalanceCents: number; contributionCents: number; interestCents: number; expenditureCents: number; endBalanceCents: number; shortfall: boolean };

/** Projection du fonds de prévoyance sur plusieurs années. */
export function reserveProjection(input: {
  startYear: number;
  balanceCents: number;
  annualContributionCents: number;
  expendituresByYear: Readonly<Record<number, number>>;
  years: number;
  interestPercent?: number;
}): ReserveYear[] {
  const rows: ReserveYear[] = [];
  let balance = input.balanceCents;
  for (let index = 0; index < input.years; index += 1) {
    const year = input.startYear + index;
    const interest = Math.round((balance * (input.interestPercent ?? 0)) / 100);
    const expenditure = input.expendituresByYear[year] ?? 0;
    const end = balance + input.annualContributionCents + interest - expenditure;
    rows.push({ year, startBalanceCents: balance, contributionCents: input.annualContributionCents, interestCents: interest, expenditureCents: expenditure, endBalanceCents: end, shortfall: end < 0 });
    balance = end;
  }
  return rows;
}

/** Cotisation annuelle constante minimale pour que le fonds ne passe jamais sous zéro sur l'horizon. */
export function requiredAnnualContributionCents(input: { balanceCents: number; expendituresByYear: Readonly<Record<number, number>>; startYear: number; years: number; interestPercent?: number }): number {
  const test = (contribution: number) =>
    reserveProjection({ ...input, annualContributionCents: contribution }).every((row) => !row.shortfall);
  if (test(0)) return 0;
  let low = 0;
  let high = Math.max(1, Object.values(input.expendituresByYear).reduce((sum, value) => sum + value, 0));
  while (!test(high)) high *= 2;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (test(mid)) high = mid;
    else low = mid;
  }
  return high;
}

export type BudgetVariance = { category: string; budgetCents: number; actualCents: number; varianceCents: number; variancePct: number };

/** Écart budgétaire par catégorie (positif = dépassement). */
export function budgetVariance(budget: Readonly<Record<string, number>>, actual: Readonly<Record<string, number>>): BudgetVariance[] {
  const categories = [...new Set([...Object.keys(budget), ...Object.keys(actual)])].sort();
  return categories.map((category) => {
    const b = budget[category] ?? 0;
    const a = actual[category] ?? 0;
    return { category, budgetCents: b, actualCents: a, varianceCents: a - b, variancePct: b > 0 ? Math.round(((a - b) / b) * 10_000) / 100 : 0 };
  });
}

export type Ballot = { unitId: string; choice: "for" | "against" | "abstain" };

/**
 * Dépouillement pondéré par quote-part. Le quorum se mesure sur les parts représentées (abstentions comprises) ;
 * la majorité sur les parts « pour » contre « contre ». Les seuils sont des paramètres, pas des règles légales :
 * vérifiez la déclaration de copropriété et la loi applicable.
 */
export function tallyBallots(input: {
  units: readonly UnitShare[];
  ballots: readonly Ballot[];
  quorumPercent?: number;
  /** Pourcentage de « pour » exigé parmi les votes exprimés (pour + contre), strictement dépassé. Par défaut 50. */
  requiredPercent?: number;
}) {
  const shares = new Map(input.units.map((unit) => [unit.id, unit.sharePercent]));
  const seen = new Set<string>();
  let forShare = 0;
  let againstShare = 0;
  let abstainShare = 0;
  for (const ballot of input.ballots) {
    const share = shares.get(ballot.unitId);
    if (share === undefined || seen.has(ballot.unitId)) continue; // une unité ne vote qu'une fois
    seen.add(ballot.unitId);
    if (ballot.choice === "for") forShare += share;
    else if (ballot.choice === "against") againstShare += share;
    else abstainShare += share;
  }
  const totalShare = input.units.reduce((sum, unit) => sum + unit.sharePercent, 0);
  const represented = forShare + againstShare + abstainShare;
  const round = (value: number) => Math.round(value * 1000) / 1000;
  const cast = forShare + againstShare;
  const forPct = cast > 0 ? (forShare / cast) * 100 : 0;
  const quorumMet = totalShare > 0 && (represented / totalShare) * 100 >= (input.quorumPercent ?? 0);
  const required = input.requiredPercent ?? 50;
  const result: "no_quorum" | "carried" | "defeated" = !quorumMet ? "no_quorum" : forPct > required ? "carried" : "defeated";
  return {
    forShare: round(forShare), againstShare: round(againstShare), abstainShare: round(abstainShare),
    representedPct: totalShare > 0 ? round((represented / totalShare) * 100) : 0,
    forPct: round(forPct), quorumMet, result,
  };
}
