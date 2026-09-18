const DAY_MS = 86_400_000;

export interface RentPeriod {
  unitId: string;
  effectiveFrom: Date;
  effectiveTo?: Date;
  monthlyRentMinor: number;
  rentable: boolean;
}

function utcDay(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function proratedMonthlyRent(
  monthlyRentMinor: number,
  activeFrom: Date,
  activeTo: Date,
): bigint {
  let cursor = utcDay(activeFrom);
  const end = utcDay(activeTo);
  let total = 0n;
  while (cursor <= end) {
    const monthEnd = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0));
    const segmentEnd = monthEnd < end ? monthEnd : end;
    const days = Math.floor((segmentEnd.getTime() - cursor.getTime()) / DAY_MS) + 1;
    const daysInMonth = monthEnd.getUTCDate();
    total += (BigInt(monthlyRentMinor) * BigInt(days) + BigInt(Math.floor(daysInMonth / 2))) / BigInt(daysInMonth);
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1));
  }
  return total;
}

export function grossPotentialRent(
  periods: RentPeriod[],
  reportStart: Date,
  reportEnd: Date,
) {
  let total = 0n;
  for (const period of periods) {
    if (!period.rentable) continue;
    const start = period.effectiveFrom > reportStart ? period.effectiveFrom : reportStart;
    const periodEnd = period.effectiveTo || reportEnd;
    const end = periodEnd < reportEnd ? periodEnd : reportEnd;
    if (start <= end) total += proratedMonthlyRent(period.monthlyRentMinor, start, end);
  }
  return total;
}
