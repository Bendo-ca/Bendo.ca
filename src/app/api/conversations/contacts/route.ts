/**
 * Bendo - Conversation Contacts API
 * Returns active users available to add to conversations
 */

import { NextRequest } from "next/server";
import {
  AuthenticatedAccessUser,
  withPermissionAndDB,
  createErrorResponse,
  createSuccessResponse,
} from "@/lib/api-utils";
import { UserRole } from "@/types";
import { User } from "@/models";
import { ownerTenantFilter } from "@/lib/owner-scope";

const DEFAULT_VISIBLE_ROLES: Partial<Record<UserRole, UserRole[]>> = {
  [UserRole.TENANT]: [UserRole.ADMIN, UserRole.MANAGER],
  [UserRole.MANAGER]: [UserRole.ADMIN, UserRole.MANAGER, UserRole.TENANT],
  [UserRole.ADMIN]: [UserRole.ADMIN, UserRole.MANAGER, UserRole.TENANT],
};

const ALLOWED_ROLES = Object.values(UserRole);

export const GET = withPermissionAndDB("profile_management")(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    context?: { tenantIdentityIds?: unknown[] }
  ) => {
    try {
      const { searchParams } = new URL(request.url);
      const search = searchParams.get("search")?.trim() ?? "";
      const limit = Math.min(
        Number.parseInt(searchParams.get("limit") ?? "50", 10) || 50,
        200
      );

      const rolesParam = searchParams.get("roles");
      const excludeRolesParam = searchParams.get("excludeRoles");

      // An owner talks to administrators and to their own tenants only —
      // never to other owners.
      const visibleRoles = user.ownerScope
        ? [UserRole.ADMIN, UserRole.TENANT]
        : DEFAULT_VISIBLE_ROLES[
            (user.systemRole ?? UserRole.TENANT) as UserRole
          ] ?? [];
      const requestedRoles = rolesParam
        ? rolesParam
            .split(",")
            .map((role) => role.trim())
            .filter((role): role is UserRole =>
              ALLOWED_ROLES.includes(role as UserRole)
            )
        : visibleRoles;
      // Query parameters may narrow the caller's contact scope, never widen it.
      const roleFilterValues = requestedRoles.filter((role) =>
        visibleRoles.includes(role)
      );

      const excludeRoleValues = excludeRolesParam
        ? excludeRolesParam
            .split(",")
            .map((role) => role.trim())
            .filter(Boolean)
        : undefined;

      const filter: Record<string, unknown> = {
        _id: { $ne: user.id },
        isActive: true,
        deletedAt: null,
      };

      filter.role = { $in: roleFilterValues };

      if (excludeRoleValues && excludeRoleValues.length > 0) {
        filter.role = {
          ...(filter.role as Record<string, unknown> | undefined),
          $nin: excludeRoleValues,
        };
      }

      if (search) {
        filter.$or = [
          { firstName: { $regex: search, $options: "i" } },
          { lastName: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } },
        ];
      }

      if (user.ownerScope) {
        filter.$and = [
          {
            $or: [
              { role: UserRole.ADMIN },
              await ownerTenantFilter(user),
            ],
          },
        ];
      } else if (user.isTenant) {
        // A tenant sees administrators and the owners/managers of the
        // properties they rent, not every owner on the platform.
        const [{ Lease, Property }, tenantIds] = [
          await import("@/models"),
          context?.tenantIdentityIds?.length
            ? context.tenantIdentityIds
            : [user.id],
        ];
        const leases = await Lease.find({ tenantId: { $in: tenantIds } })
          .select("propertyId")
          .lean();
        const properties = await Property.find({
          _id: { $in: leases.map((lease: any) => lease.propertyId) },
        })
          .select("ownerId managerId")
          .lean();
        const staffIds = properties
          .flatMap((property: any) => [property.ownerId, property.managerId])
          .filter(Boolean);
        filter.$and = [
          { $or: [{ role: UserRole.ADMIN }, { _id: { $in: staffIds } }] },
        ];
      }

      const users = await User.find(filter)
        .select("firstName lastName email role avatar isActive")
        .sort({ firstName: 1, lastName: 1 })
        .limit(limit)
        .lean();

      const formatted = users.map((u) => ({
        id: u._id.toString(),
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        role: u.role,
        avatar: u.avatar ?? null,
        isActive: u.isActive,
      }));

      return createSuccessResponse({
        users: formatted,
        total: formatted.length,
      });
    } catch (error) {
      console.error("Failed to fetch conversation contacts:", error);
      return createErrorResponse("Failed to fetch contacts", 500);
    }
  }
);
