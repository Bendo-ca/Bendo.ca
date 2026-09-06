/**
 * PropertyPro - Property Tenants API
 * Get tenants associated with a specific property through their leases.
 * One row per tenant; the representative unit/lease prefers the ACTIVE lease,
 * and every matched lease is listed under `leases` for multi-unit tenants.
 */

import { NextRequest } from "next/server";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withPermissionAndDB,
  isValidObjectId,
} from "@/lib/api-utils";
import { LeaseStatus } from "@/types";
import Lease from "@/models/Lease";
import Tenant from "@/models/Tenant";
import Property from "@/models/Property";

interface UnitInfo {
  id: unknown;
  unitNumber: string;
  type: string;
}

interface LeaseInfo {
  id: unknown;
  startDate: Date;
  endDate: Date;
  status: string;
  monthlyRent: number;
}

export const GET = withPermissionAndDB("property_view")(
  async (
    _user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id: propertyId } = await params;

      // Validate property ID
      if (!isValidObjectId(propertyId)) {
        return createErrorResponse("Invalid property ID", 400);
      }

      // Get query parameters
      const { searchParams } = new URL(request.url);
      const status = searchParams.get("status") || "active";
      const unitId = searchParams.get("unitId"); // Optional unit filter
      if (unitId && !isValidObjectId(unitId)) {
        return createErrorResponse("Invalid unit ID", 400);
      }

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/auth-sql");
        const props = await mysqlQuery<any[]>(
          "SELECT id FROM properties WHERE id = ? LIMIT 1",
          [propertyId]
        );
        if (!props.length) {
          return createErrorResponse("Property not found", 404);
        }

        let sql = `
          SELECT l.*, u.firstName, u.lastName, u.email, u.phone, u.avatar, u.tenantStatus,
                 un.unitNumber, un.bedrooms, un.bathrooms
          FROM leases l
          LEFT JOIN users u ON l.tenantId = u.id
          LEFT JOIN units un ON l.unitId = un.id
          WHERE l.propertyId = ?
        `;
        const params: any[] = [propertyId];

        if (unitId) {
          sql += " AND l.unitId = ?";
          params.push(unitId);
        }

        if (status === "active") {
          sql += " AND l.status = 'ACTIVE'";
        } else if (status === "expired") {
          sql += " AND l.status = 'EXPIRED'";
        } else if (status === "past") {
          sql += " AND l.status IN ('EXPIRED', 'TERMINATED')";
        } else if (status !== "all") {
          sql += " AND l.status = ?";
          params.push(status.toUpperCase());
        }

        sql += " ORDER BY l.startDate DESC";

        const leaseRows = await mysqlQuery<any[]>(sql, params);
        const tenantMap = new Map<string, any>();

        for (const row of leaseRows) {
          const tenantId = row.tenantId || row.id;
          const unitInfo = row.unitId
            ? {
                id: row.unitId,
                unitNumber: row.unitNumber ?? "",
                type: "apartment",
              }
            : null;
          const leaseInfo = {
            id: row.id,
            startDate: row.startDate,
            endDate: row.endDate,
            status: row.status,
            monthlyRent: Number(row.rentAmount || 0),
          };

          const existing = tenantMap.get(tenantId);
          if (existing) {
            existing.leases.push({ ...leaseInfo, unit: unitInfo });
            if (
              leaseInfo.status === "ACTIVE" &&
              existing.lease?.status !== "ACTIVE"
            ) {
              existing.lease = leaseInfo;
              existing.unit = unitInfo;
              existing.status = leaseInfo.status;
            }
            continue;
          }

          tenantMap.set(tenantId, {
            id: tenantId,
            userId: tenantId,
            firstName: row.firstName ?? "",
            lastName: row.lastName ?? "",
            email: row.email ?? "",
            phone: row.phone ?? "",
            avatar: row.avatar,
            unit: unitInfo,
            lease: leaseInfo,
            leases: [{ ...leaseInfo, unit: unitInfo }],
            emergencyContact: null,
            moveInDate: row.startDate ?? null,
            moveOutDate: row.endDate ?? null,
            status: leaseInfo.status,
          });
        }

        const tenants = Array.from(tenantMap.values());
        return createSuccessResponse({
          tenants,
          total: tenants.length,
          status,
        });
      }

      // A missing property must be a 404, not an empty tenant list
      const property = await Property.findById(propertyId)
        .select("units._id units.unitNumber units.unitType")
        .lean();
      if (!property) {
        return createErrorResponse("Property not found", 404);
      }

      const leaseQuery: Record<string, unknown> = { propertyId };

      // Add unit filter if specified
      if (unitId) {
        leaseQuery.unitId = unitId;
      }

      // Filter by lease lifecycle status. Status alone decides residency: an
      // ACTIVE lease past its end date (expiry cron not yet run) is still the
      // current tenant, and a date-only "expired" filter used to sweep in
      // drafts and terminated leases.
      if (status === "active") {
        leaseQuery.status = LeaseStatus.ACTIVE;
      } else if (status === "expired") {
        leaseQuery.status = LeaseStatus.EXPIRED;
      } else if (status === "past") {
        leaseQuery.status = {
          $in: [LeaseStatus.EXPIRED, LeaseStatus.TERMINATED],
        };
      } else if (status !== "all") {
        leaseQuery.status = status;
      }

      // Find leases and populate tenant information (units are embedded in
      // Property, so unit details are matched from the property document).
      const leases = await Lease.find(leaseQuery)
        .populate(
          "tenantId",
          "firstName lastName email phone avatar moveInDate moveOutDate tenantStatus"
        )
        .sort({ startDate: -1 })
        .lean();

      // Enrich with tenant profile data (emergency contacts)
      const tenantUserIds = [
        ...new Set(
          leases
            .filter((lease: any) => lease.tenantId?._id)
            .map((lease: any) => String(lease.tenantId._id))
        ),
      ];
      const profiles = tenantUserIds.length
        ? await Tenant.find({ userId: { $in: tenantUserIds } })
            .select("userId emergencyContacts")
            .lean()
        : [];
      const profileByUserId = new Map(
        profiles.map((profile: any) => [String(profile.userId), profile])
      );

      const toUnitInfo = (lease: any): UnitInfo | null => {
        if (!lease.unitId || !property.units) return null;
        const unit = property.units.find(
          (candidate: any) =>
            candidate._id?.toString() === lease.unitId.toString()
        );
        return unit
          ? {
              id: unit._id,
              unitNumber: unit.unitNumber ?? "",
              type: unit.unitType ?? "apartment",
            }
          : null;
      };

      const toLeaseInfo = (lease: any): LeaseInfo => ({
        id: lease._id,
        startDate: lease.startDate,
        endDate: lease.endDate,
        status: lease.status,
        monthlyRent: lease.terms?.rentAmount || 0,
      });

      // One entry per tenant. Leases arrive newest-first; an ACTIVE lease
      // always wins as the representative unit/lease, and every matched lease
      // is kept under `leases` so multi-unit tenants aren't hidden.
      const tenantMap = new Map<string, any>();

      for (const lease of leases as any[]) {
        const tenantUser = lease.tenantId;
        if (!tenantUser?._id) continue;

        const key = String(tenantUser._id);
        const unitInfo = toUnitInfo(lease);
        const leaseInfo = toLeaseInfo(lease);

        const existing = tenantMap.get(key);
        if (existing) {
          existing.leases.push({ ...leaseInfo, unit: unitInfo });
          if (
            leaseInfo.status === LeaseStatus.ACTIVE &&
            existing.lease?.status !== LeaseStatus.ACTIVE
          ) {
            existing.lease = leaseInfo;
            existing.unit = unitInfo;
            existing.status = leaseInfo.status;
          }
          continue;
        }

        const profile = profileByUserId.get(key);
        tenantMap.set(key, {
          id: tenantUser._id,
          userId: tenantUser._id,
          firstName: tenantUser.firstName ?? "",
          lastName: tenantUser.lastName ?? "",
          email: tenantUser.email ?? "",
          phone: tenantUser.phone ?? "",
          avatar: tenantUser.avatar,
          unit: unitInfo,
          lease: leaseInfo,
          leases: [{ ...leaseInfo, unit: unitInfo }],
          emergencyContact: profile?.emergencyContacts?.[0] ?? null,
          moveInDate: tenantUser.moveInDate ?? null,
          moveOutDate: tenantUser.moveOutDate ?? null,
          // Derived from the representative lease, not hardcoded
          status: leaseInfo.status,
        });
      }

      const tenants = Array.from(tenantMap.values());

      return createSuccessResponse({
        tenants,
        total: tenants.length,
        status,
      });
    } catch (error) {
      return handleApiError(error, "Failed to fetch property tenants");
    }
  }
);
