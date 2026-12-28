/** Résidences pour aînés (volet administratif seulement : aucun dossier clinique ni médication). */
import { daysBetween, startOfUtcDay, addDays } from "./common";

export function averageLengthOfStayDays(stays: readonly { startDate: Date; endDate?: Date | null }[], asOf: Date): number {
  const lengths = stays
    .filter((stay) => startOfUtcDay(stay.startDate) <= startOfUtcDay(asOf))
    .map((stay) => {
      const end = stay.endDate && startOfUtcDay(stay.endDate) < startOfUtcDay(asOf) ? stay.endDate : asOf;
      return Math.max(0, daysBetween(stay.startDate, end));
    });
  return lengths.length ? Math.round(lengths.reduce((sum, value) => sum + value, 0) / lengths.length) : 0;
}

export function revenuePerResidentCents(revenueCents: number, residents: number): number {
  return residents > 0 ? Math.round(revenueCents / residents) : 0;
}

/** Personnel minimal pour un ratio « résidents par employé » fixé par l'exploitant. 0 si aucun ratio n'est défini. */
export function staffingRequirement(residents: number, residentsPerStaff: number | undefined): number {
  if (!residentsPerStaff || residentsPerStaff <= 0 || residents <= 0) return 0;
  return Math.ceil(residents / residentsPerStaff);
}

export function upcomingAdmissions<T extends { status: string; startDate: Date }>(agreements: readonly T[], pendingStatus: string, from: Date, days: number): T[] {
  const start = startOfUtcDay(from).getTime();
  const end = addDays(from, days).getTime();
  return agreements
    .filter((agreement) => agreement.status === pendingStatus && agreement.startDate.getTime() >= start && agreement.startDate.getTime() < end)
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
}
