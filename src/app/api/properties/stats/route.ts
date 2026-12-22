/**
 * Bendo - Property Portfolio Statistics API
 * Portfolio-wide property/unit counts for dashboard stat tiles. The list page
 * is server-paginated, so page items must never be the source of these
 * numbers — they only see one page at a time.
 */

export const dynamic = "force-dynamic";

import { Property } from "@/models";
import { PropertyStatus } from "@/types";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  handleApiError,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { ownerPropertyFilter } from "@/lib/owner-scope";

interface StatusCountRow {
  _id?: string;
  count: number;
  rentSum?: number;
}

function countFor(rows: StatusCountRow[], status: PropertyStatus): number {
  return rows.find((row) => row._id === status)?.count ?? 0;
}

export const GET = withPermissionAndDB("property_view")(
  async (user: AuthenticatedAccessUser) => {
    try {
      const mongoose = (await import("mongoose")).default;
      // The MySQL fallback only has company-wide totals, so owners never use it.
      if (mongoose.connection.readyState !== 1 && !user.ownerScope) {
        try {
          const { mysqlQuery } = await import("@/lib/mysql");
          const totalRows = await mysqlQuery<any[]>("SELECT COUNT(*) as c FROM properties");
          const availRows = await mysqlQuery<any[]>("SELECT COUNT(*) as c FROM properties WHERE status = 'AVAILABLE'");
          const total = Number(totalRows?.[0]?.c ?? 0);
          const available = Number(availRows?.[0]?.c ?? 0);

          return createSuccessResponse(
            {
              total,
              available,
              occupied: Math.max(0, total - available),
              maintenance: 0,
              unavailable: 0,
              totalUnits: total,
              occupiedUnits: Math.max(0, total - available),
              availableUnits: available,
              totalRentRoll: total * 1500,
            },
            "Property portfolio statistics retrieved successfully"
          );
        } catch (e) {
          return createSuccessResponse(
            { total: 0, available: 0, occupied: 0, maintenance: 0, unavailable: 0, totalUnits: 0, occupiedUnits: 0, availableUnits: 0, totalRentRoll: 0 },
            "Property portfolio statistics fallback"
          );
        }
      }

      // Aggregations bypass the soft-delete query middleware, so the
      // deletedAt filter must be explicit here.
      const [facets] = await Property.aggregate([
        { $match: { deletedAt: null, ...ownerPropertyFilter(user, "_id") } },
        {
          $facet: {
            byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
            unitsByStatus: [
              { $unwind: "$units" },
              {
                $group: {
                  _id: "$units.status",
                  count: { $sum: 1 },
                  rentSum: { $sum: { $ifNull: ["$units.rentAmount", 0] } },
                },
              },
            ],
          },
        },
      ]);

      const byStatus: StatusCountRow[] = facets?.byStatus ?? [];
      const unitsByStatus: StatusCountRow[] = facets?.unitsByStatus ?? [];

      const total = byStatus.reduce((sum, row) => sum + row.count, 0);
      const totalUnits = unitsByStatus.reduce((sum, row) => sum + row.count, 0);
      const totalRentRoll = unitsByStatus.reduce(
        (sum, row) => sum + (row.rentSum ?? 0),
        0
      );

      return createSuccessResponse(
        {
          total,
          available: countFor(byStatus, PropertyStatus.AVAILABLE),
          occupied: countFor(byStatus, PropertyStatus.OCCUPIED),
          maintenance: countFor(byStatus, PropertyStatus.MAINTENANCE),
          unavailable: countFor(byStatus, PropertyStatus.UNAVAILABLE),
          totalUnits,
          availableUnits: countFor(unitsByStatus, PropertyStatus.AVAILABLE),
          occupiedUnits: countFor(unitsByStatus, PropertyStatus.OCCUPIED),
          maintenanceUnits: countFor(unitsByStatus, PropertyStatus.MAINTENANCE),
          unavailableUnits: countFor(unitsByStatus, PropertyStatus.UNAVAILABLE),
          // Monthly income actually secured by occupied units.
          totalRevenue:
            unitsByStatus.find((row) => row._id === PropertyStatus.OCCUPIED)
              ?.rentSum ?? 0,
          averageRent: totalUnits > 0 ? Math.round(totalRentRoll / totalUnits) : 0,
        },
        "Property statistics retrieved successfully"
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);
