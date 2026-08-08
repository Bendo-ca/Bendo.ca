import { Lease } from "@/models";
import { UNIT_RESERVING_LEASE_STATUSES } from "@/lib/leases/lifecycle-algorithms";

export function unitReservationKey(propertyId: unknown, unitId: unknown): string {
  return `${String(propertyId)}:${String(unitId)}`;
}

export interface UnitReservationPeriod {
  startDate: Date;
  endDate: Date;
  status: string;
}

export async function getUnitReservationPeriods(
  propertyIds: unknown[]
): Promise<Map<string, UnitReservationPeriod[]>> {
  const result = new Map<string, UnitReservationPeriod[]>();
  if (propertyIds.length === 0) return result;
  const leases = await Lease.find({
    propertyId: { $in: propertyIds },
    status: { $in: UNIT_RESERVING_LEASE_STATUSES },
    deletedAt: null,
  })
    .select("propertyId unitId startDate endDate status")
    .lean();
  for (const lease of leases) {
    const key = unitReservationKey(lease.propertyId, lease.unitId);
    const periods = result.get(key) ?? [];
    periods.push({
      startDate: lease.startDate,
      endDate: lease.endDate,
      status: lease.status,
    });
    result.set(key, periods);
  }
  return result;
}

export async function getReservedUnitKeys(
  propertyIds: unknown[],
  period?: { startDate: Date; endDate: Date }
): Promise<Set<string>> {
  if (propertyIds.length === 0) return new Set();
  const query: Record<string, unknown> = {
    propertyId: { $in: propertyIds },
    status: { $in: UNIT_RESERVING_LEASE_STATUSES },
    deletedAt: null,
  };
  if (period) {
    query.startDate = { $lte: period.endDate };
    query.endDate = { $gte: period.startDate };
  }
  const leases = await Lease.find(query)
    .select("propertyId unitId")
    .lean();
  return new Set(
    leases.map((lease) => unitReservationKey(lease.propertyId, lease.unitId))
  );
}
