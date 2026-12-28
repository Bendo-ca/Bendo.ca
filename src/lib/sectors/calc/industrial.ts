/** Industriel : quais, équipements, énergie, remplacement. */
import { addDays, daysBetween, intervalsOverlap } from "./common";

export type Booking = { id?: string; resourceId: string; start: Date; end: Date };

export function bookingConflicts(existing: readonly Booking[], candidate: Booking): Booking[] {
  return existing.filter(
    (booking) =>
      booking.resourceId === candidate.resourceId &&
      booking.id !== candidate.id &&
      intervalsOverlap({ start: booking.start, end: booking.end }, { start: candidate.start, end: candidate.end }),
  );
}

/** Heures réservées / heures d'ouverture des quais sur la fenêtre (les réservations sont rognées à la fenêtre). */
export function dockUtilizationPct(bookings: readonly Booking[], dockCount: number, windowStart: Date, windowEnd: Date, openHoursPerDay: number): number {
  const days = Math.max(0, daysBetween(windowStart, windowEnd));
  const available = dockCount * days * openHoursPerDay;
  if (available <= 0) return 0;
  let booked = 0;
  for (const booking of bookings) {
    const start = Math.max(booking.start.getTime(), windowStart.getTime());
    const end = Math.min(booking.end.getTime(), windowEnd.getTime());
    if (end > start) booked += (end - start) / 3_600_000;
  }
  return Math.min(100, Math.round((booked / available) * 10_000) / 100);
}

export type ServiceDue = "ok" | "due_soon" | "overdue";

export function nextServiceDate(lastServiceDate: Date, intervalDays: number): Date {
  return addDays(lastServiceDate, intervalDays);
}

export function serviceStatus(lastServiceDate: Date, intervalDays: number, asOf: Date, warnDays = 14): ServiceDue {
  const left = daysBetween(asOf, nextServiceDate(lastServiceDate, intervalDays));
  if (left < 0) return "overdue";
  return left <= warnDays ? "due_soon" : "ok";
}

/** Intensité énergétique annualisée (kWh par pied carré par an) à partir d'un relevé sur `days` jours. */
export function energyIntensityKwhPerSqftYear(kwh: number, areaSqft: number, days: number): number {
  if (!(areaSqft > 0) || !(days > 0)) return 0;
  return Math.round(((kwh / areaSqft) * (365 / days)) * 100) / 100;
}

export function replacementForecast(installDate: Date, lifespanYears: number, asOf: Date) {
  const ageYears = Math.max(0, daysBetween(installDate, asOf) / 365.25);
  const remaining = Math.max(0, lifespanYears - ageYears);
  return {
    ageYears: Math.round(ageYears * 10) / 10,
    remainingYears: Math.round(remaining * 10) / 10,
    replacementYear: installDate.getUTCFullYear() + Math.ceil(lifespanYears),
    pastLifespan: ageYears >= lifespanYears,
  };
}

export function operatingExpenseRecoveryPct(recoveredCents: number, operatingExpensesCents: number): number {
  return operatingExpensesCents > 0 ? Math.round((recoveredCents / operatingExpensesCents) * 10_000) / 100 : 0;
}
