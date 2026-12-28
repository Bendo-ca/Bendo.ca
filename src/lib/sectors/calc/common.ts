/**
 * Calculs communs à tous les secteurs : périodes, occupation, créances, durée moyenne des baux.
 * Tout est en UTC et en cents entiers. Aucune dépendance à la base de données.
 */
import type { RatePeriod } from "../types";

const DAY_MS = 86_400_000;

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Nombre de jours entiers entre deux dates (b − a), à la journée UTC. */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfUtcDay(b).getTime() - startOfUtcDay(a).getTime()) / DAY_MS);
}

export function addDays(date: Date, days: number): Date {
  return new Date(startOfUtcDay(date).getTime() + days * DAY_MS);
}

export function daysInUtcMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Un semestre vaut 4 mois (septembre-décembre, janvier-avril, mai-août) ; une nuit, un douzième d'année / 30,4. */
export const SEMESTER_MONTHS = 4;

/** Montant mensuel équivalent d'un tarif exprimé dans une autre période. */
export function monthlyEquivalentCents(rateCents: number, period: RatePeriod): number {
  switch (period) {
    case "month": return rateCents;
    case "year": return Math.round(rateCents / 12);
    case "semester": return Math.round(rateCents / SEMESTER_MONTHS);
    case "week": return Math.round((rateCents * 52) / 12);
    case "night": return Math.round((rateCents * 365) / 12);
  }
}

/** Fraction d'un mois occupée entre start et end (end exclu), selon les jours réels du mois. */
export function monthProrationFraction(monthStart: Date, start: Date, end?: Date | null): number {
  const year = monthStart.getUTCFullYear();
  const month = monthStart.getUTCMonth();
  const length = daysInUtcMonth(year, month);
  const first = startOfUtcDay(new Date(Date.UTC(year, month, 1)));
  const next = addDays(first, length);
  const from = startOfUtcDay(start) > first ? startOfUtcDay(start) : first;
  const until = end && startOfUtcDay(end) < next ? startOfUtcDay(end) : next;
  const days = daysBetween(from, until);
  return days <= 0 ? 0 : Math.min(1, days / length);
}

export function prorateMonthCents(monthlyCents: number, monthStart: Date, start: Date, end?: Date | null): number {
  return Math.round(monthlyCents * monthProrationFraction(monthStart, start, end));
}

/** Répartit un total en n versements dont la somme est exacte (les premiers versements reçoivent les cents en trop). */
export function splitInstallments(totalCents: number, count: number): number[] {
  if (!Number.isInteger(count) || count < 1) return [];
  const base = Math.trunc(totalCents / count);
  let remainder = totalCents - base * count;
  const direction = remainder < 0 ? -1 : 1;
  return Array.from({ length: count }, () => {
    if (remainder === 0) return base;
    remainder -= direction;
    return base + direction;
  });
}

// ----- Occupation ---------------------------------------------------------------------------

export type SpaceLite = {
  id: string;
  propertyId: string;
  areaSqft?: number;
  capacity: number;
  status: string;
  listRateCents: number;
  ratePeriod: RatePeriod;
};

export type AgreementLite = {
  id: string;
  spaceId: string;
  propertyId: string;
  status: string;
  startDate: Date;
  endDate?: Date | null;
  rateCents: number;
  ratePeriod: RatePeriod;
  partyId?: string;
};

export type OccupancyOptions = {
  occupyingStatuses: readonly string[];
  capacityIsBeds: boolean;
};

export function isOccupyingAt(agreement: AgreementLite, at: Date, occupyingStatuses: readonly string[]): boolean {
  if (!occupyingStatuses.includes(agreement.status)) return false;
  const day = startOfUtcDay(at).getTime();
  if (startOfUtcDay(agreement.startDate).getTime() > day) return false;
  return !agreement.endDate || startOfUtcDay(agreement.endDate).getTime() > day;
}

export function billableUnits(space: SpaceLite, capacityIsBeds: boolean): number {
  return capacityIsBeds ? Math.max(1, space.capacity) : 1;
}

export type OccupancyStats = {
  availableSpaces: number;
  occupiedSpaces: number;
  vacantSpaces: number;
  availableUnits: number;
  occupiedUnits: number;
  physicalOccupancyPct: number;
  availableAreaSqft: number;
  occupiedAreaSqft: number;
  areaOccupancyPct: number;
  potentialMonthlyCents: number;
  inPlaceMonthlyCents: number;
  economicOccupancyPct: number;
};

function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 10_000) / 100 : 0;
}

/** Occupation à une date. Les espaces hors service (« offline ») ne comptent ni comme disponibles ni comme vacants. */
export function occupancyStats(
  spaces: readonly SpaceLite[],
  agreements: readonly AgreementLite[],
  at: Date,
  options: OccupancyOptions,
): OccupancyStats {
  const live = spaces.filter((space) => space.status !== "offline");
  const bySpace = new Map<string, AgreementLite[]>();
  for (const agreement of agreements) {
    if (!isOccupyingAt(agreement, at, options.occupyingStatuses)) continue;
    const list = bySpace.get(agreement.spaceId) ?? [];
    list.push(agreement);
    bySpace.set(agreement.spaceId, list);
  }

  let occupiedSpaces = 0;
  let availableUnits = 0;
  let occupiedUnits = 0;
  let availableArea = 0;
  let occupiedArea = 0;
  let potential = 0;
  let inPlace = 0;

  for (const space of live) {
    const units = billableUnits(space, options.capacityIsBeds);
    const here = bySpace.get(space.id) ?? [];
    const used = Math.min(units, here.length);
    availableUnits += units;
    occupiedUnits += used;
    if (used > 0) occupiedSpaces += 1;
    const area = space.areaSqft ?? 0;
    availableArea += area;
    if (used > 0) occupiedArea += area;
    potential += monthlyEquivalentCents(space.listRateCents, space.ratePeriod) * units;
    for (const agreement of here.slice(0, units)) inPlace += monthlyEquivalentCents(agreement.rateCents, agreement.ratePeriod);
  }

  return {
    availableSpaces: live.length,
    occupiedSpaces,
    vacantSpaces: live.length - occupiedSpaces,
    availableUnits,
    occupiedUnits,
    physicalOccupancyPct: pct(occupiedUnits, availableUnits),
    availableAreaSqft: availableArea,
    occupiedAreaSqft: occupiedArea,
    areaOccupancyPct: pct(occupiedArea, availableArea),
    potentialMonthlyCents: potential,
    inPlaceMonthlyCents: inPlace,
    economicOccupancyPct: pct(inPlace, potential),
  };
}

// ----- Créances -----------------------------------------------------------------------------

export type ChargeLite = {
  status: "pending" | "paid" | "void";
  amountCents: number;
  paidCents: number;
  dueDate: Date;
  kind: string;
  agreementId?: string;
  spaceId?: string;
};

export function balanceCents(charge: ChargeLite): number {
  return charge.status === "pending" ? Math.max(0, charge.amountCents - charge.paidCents) : 0;
}

export function receivables(charges: readonly ChargeLite[], asOf: Date) {
  let open = 0;
  let overdue = 0;
  let billed = 0;
  let collected = 0;
  for (const charge of charges) {
    if (charge.status === "void") continue;
    const balance = balanceCents(charge);
    open += balance;
    if (balance > 0 && startOfUtcDay(charge.dueDate).getTime() < startOfUtcDay(asOf).getTime()) overdue += balance;
    if (startOfUtcDay(charge.dueDate).getTime() <= startOfUtcDay(asOf).getTime()) {
      billed += charge.amountCents;
      collected += Math.min(charge.amountCents, charge.status === "paid" ? charge.amountCents : charge.paidCents);
    }
  }
  return { openCents: open, overdueCents: overdue, billedCents: billed, collectedCents: collected, collectionRatePct: pct(collected, billed) };
}

// ----- Durée des baux -----------------------------------------------------------------------

/** Durée résiduelle moyenne pondérée (en années). Poids = loyer mensuel équivalent. Les ententes sans fin sont ignorées. */
export function weightedAverageLeaseExpiryYears(agreements: readonly AgreementLite[], asOf: Date, occupyingStatuses: readonly string[]): number {
  let weighted = 0;
  let weights = 0;
  for (const agreement of agreements) {
    if (!isOccupyingAt(agreement, asOf, occupyingStatuses) || !agreement.endDate) continue;
    const years = Math.max(0, daysBetween(asOf, agreement.endDate) / 365);
    const weight = monthlyEquivalentCents(agreement.rateCents, agreement.ratePeriod);
    weighted += years * weight;
    weights += weight;
  }
  return weights > 0 ? Math.round((weighted / weights) * 100) / 100 : 0;
}

/** Part du loyer annuel en place qui échoit dans chacune des prochaines années (exposition au renouvellement). */
export function rolloverByYear(agreements: readonly AgreementLite[], asOf: Date, occupyingStatuses: readonly string[], years = 5) {
  const buckets = Array.from({ length: years }, (_, index) => ({ yearOffset: index + 1, annualRentCents: 0, sharePct: 0 }));
  let total = 0;
  for (const agreement of agreements) {
    if (!isOccupyingAt(agreement, asOf, occupyingStatuses)) continue;
    const annual = monthlyEquivalentCents(agreement.rateCents, agreement.ratePeriod) * 12;
    total += annual;
    if (!agreement.endDate) continue;
    const remaining = daysBetween(asOf, agreement.endDate) / 365;
    const index = Math.max(0, Math.ceil(remaining) - 1);
    if (index < years) buckets[index].annualRentCents += annual;
  }
  for (const bucket of buckets) bucket.sharePct = pct(bucket.annualRentCents, total);
  return { totalAnnualRentCents: total, buckets };
}

/** Durée moyenne (en mois) des ententes terminées ou en cours jusqu'à `asOf`. */
export function averageDurationMonths(agreements: readonly AgreementLite[], asOf: Date): number {
  const durations = agreements
    .filter((agreement) => startOfUtcDay(agreement.startDate).getTime() <= startOfUtcDay(asOf).getTime())
    .map((agreement) => {
      const end = agreement.endDate && startOfUtcDay(agreement.endDate) < startOfUtcDay(asOf) ? agreement.endDate : asOf;
      return Math.max(0, daysBetween(agreement.startDate, end) / 30.4375);
    });
  if (durations.length === 0) return 0;
  return Math.round((durations.reduce((sum, value) => sum + value, 0) / durations.length) * 10) / 10;
}

// ----- Intervalles --------------------------------------------------------------------------

/** Deux intervalles [début, fin[ se chevauchent-ils ? Une fin absente veut dire « sans fin ». */
export function intervalsOverlap(
  a: { start: Date; end?: Date | null },
  b: { start: Date; end?: Date | null },
): boolean {
  const aEnd = a.end ? a.end.getTime() : Number.POSITIVE_INFINITY;
  const bEnd = b.end ? b.end.getTime() : Number.POSITIVE_INFINITY;
  return a.start.getTime() < bEnd && b.start.getTime() < aEnd;
}

/**
 * Peut-on ajouter une entente occupante sur cet espace ? Retourne les ententes en conflit.
 * `capacityUnits` : nombre d'occupants simultanés permis (lits), 1 pour un espace entier.
 */
export function agreementConflicts(
  existing: readonly AgreementLite[],
  candidate: { id?: string; spaceId: string; startDate: Date; endDate?: Date | null },
  occupyingStatuses: readonly string[],
  capacityUnits = 1,
): AgreementLite[] {
  const overlapping = existing.filter(
    (agreement) =>
      agreement.spaceId === candidate.spaceId &&
      agreement.id !== candidate.id &&
      occupyingStatuses.includes(agreement.status) &&
      intervalsOverlap({ start: agreement.startDate, end: agreement.endDate }, { start: candidate.startDate, end: candidate.endDate }),
  );
  if (capacityUnits <= 1) return overlapping;
  // Plusieurs lits : un conflit apparaît quand, à un moment donné, le nombre d'occupants atteindrait la capacité.
  const points = [candidate.startDate.getTime(), ...overlapping.map((agreement) => agreement.startDate.getTime())]
    .filter((time) => time >= candidate.startDate.getTime() && (!candidate.endDate || time < candidate.endDate.getTime()));
  for (const time of points) {
    const at = new Date(time);
    const concurrent = overlapping.filter((agreement) => isOccupyingAt(agreement, at, occupyingStatuses)).length;
    if (concurrent >= capacityUnits) return overlapping;
  }
  return [];
}
