/**
 * Bendo - Maintenance SLA / overdue rules
 *
 * The per-priority SLA table was written out four separate times — the model's
 * `isOverdue` virtual, the model's `findOverdue` static, the `overdue=true`
 * branch of GET /api/maintenance, and the list page's `getDaysOverdue`. Four
 * copies of one policy is four chances for the "Overdue" card, the overdue
 * filter and the per-row day count to disagree with each other.
 *
 * Kept free of server-only imports so the list page can share it.
 */

import { MaintenancePriority, MaintenanceStatus } from "@/types";

/** Days a request of each priority may stay open before it counts as overdue. */
export const OVERDUE_SLA_DAYS: Record<MaintenancePriority, number> = {
  [MaintenancePriority.EMERGENCY]: 1,
  [MaintenancePriority.HIGH]: 3,
  [MaintenancePriority.MEDIUM]: 7,
  [MaintenancePriority.LOW]: 14,
};

/** Statuses a request can still be worked on from. */
export const OPEN_STATUSES: MaintenanceStatus[] = [
  MaintenanceStatus.SUBMITTED,
  MaintenanceStatus.ASSIGNED,
  MaintenanceStatus.IN_PROGRESS,
];

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Mongo fragment matching every open request past its SLA.
 *
 * Returned as `$and`-able conditions rather than a bare object: the caller
 * usually already has a `status` filter of its own, and the previous code
 * assigned `query.status` directly, silently discarding whatever status the
 * operator had selected.
 */
export function buildOverdueConditions(
  now: Date = new Date()
): Record<string, unknown>[] {
  return [
    { status: { $in: OPEN_STATUSES } },
    {
      $or: (
        Object.entries(OVERDUE_SLA_DAYS) as [MaintenancePriority, number][]
      ).map(([priority, days]) => ({
        priority,
        createdAt: { $lt: new Date(now.getTime() - days * DAY_MS) },
      })),
    },
  ];
}

/**
 * Whole days a request is past its SLA; 0 when on time, closed, or unknown.
 *
 * Rounds elapsed time UP so that "> SLA" here means the same thing as the
 * `createdAt < now - SLA` comparison the query and the stats aggregation use.
 * Rounding down would leave a request that the overdue FILTER returns showing
 * a dash in the overdue COLUMN for most of its first day past the deadline.
 */
export function getDaysOverdue(
  createdAt: Date | string | undefined | null,
  priority: MaintenancePriority | undefined | null,
  status: MaintenanceStatus | undefined | null,
  now: Date = new Date(),
): number {
  if (!createdAt || !priority || !status) return 0;
  if (!OPEN_STATUSES.includes(status)) return 0;

  const sla = OVERDUE_SLA_DAYS[priority];
  if (sla === undefined) return 0;

  const created =
    typeof createdAt === "string" ? new Date(createdAt) : createdAt;
  if (Number.isNaN(created.getTime())) return 0;

  const elapsedDays = Math.ceil((now.getTime() - created.getTime()) / DAY_MS);
  return Math.max(0, elapsedDays - sla);
}
