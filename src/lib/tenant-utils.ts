/**
 * PropertyPro - Tenant Utilities
 * Helper functions for working with tenant profiles across the application
 */

import { Types, type HydratedDocument, type PopulateOptions } from "mongoose";
import { Tenant } from "@/models";
import type { ITenant } from "@/types";

interface FindTenantProfileOptions {
  /**
   * Populate configuration passed directly to Mongoose populate(). When set to
   * `true` the helper will populate the tenant's `userId` with common fields.
   */
  populate?: boolean | PopulateOptions | PopulateOptions[];
}

const DEFAULT_POPULATE: PopulateOptions = {
  path: "userId",
  select: "firstName lastName email phone",
};

/**
 * Find the optional profile extension without writing during a read request.
 */
export async function findTenantProfile(
  userId: string,
  options: FindTenantProfileOptions = {}
): Promise<HydratedDocument<ITenant> | null> {
  if (!userId) {
    return null;
  }

  const mongoose = (await import("mongoose")).default;
  if (mongoose.connection.readyState !== 1) {
    try {
      const { mysqlQuery } = await import("@/lib/mysql");
      const rows = await mysqlQuery<any[]>(
        "SELECT * FROM tenants WHERE userId = ? OR id = ? LIMIT 1",
        [userId, userId]
      );
      if (rows && rows.length > 0) {
        return {
          ...rows[0],
          _id: rows[0].id,
        } as any;
      }
      return null;
    } catch {
      return null;
    }
  }

  const { populate } = options;
  const tenant = await Tenant.findOne({ userId });

  if (!tenant) {
    return null;
  }

  if (populate) {
    const populateConfig = populate === true ? DEFAULT_POPULATE : populate;
    await tenant.populate(populateConfig);
  }

  return tenant as HydratedDocument<ITenant>;
}

export interface TenantIdentityContext {
  tenantProfile: HydratedDocument<ITenant> | null;
  tenantUserId: Types.ObjectId;
  tenantIdentityIds: Types.ObjectId[];
}

export async function resolveTenantIdentityContext(
  userId: string
): Promise<TenantIdentityContext | null> {
  const syntheticId = new Types.ObjectId("000000000000000000000000");

  const mongoose = (await import("mongoose")).default;
  if (mongoose.connection.readyState !== 1 || !Types.ObjectId.isValid(userId)) {
    try {
      const { mysqlQuery } = await import("@/lib/mysql");
      const rows = await mysqlQuery<any[]>(
        "SELECT * FROM tenants WHERE userId = ? OR id = ? LIMIT 1",
        [userId, userId]
      );
      return {
        tenantProfile: rows?.[0] ? ({ ...rows[0], _id: rows[0].id } as any) : null,
        tenantUserId: syntheticId,
        tenantIdentityIds: [syntheticId],
      };
    } catch {
      return {
        tenantProfile: null,
        tenantUserId: syntheticId,
        tenantIdentityIds: [syntheticId],
      };
    }
  }

  const tenantUserId = new Types.ObjectId(userId);
  const tenantProfile = await findTenantProfile(userId).catch(() => null);
  const ids = new Set<string>([tenantUserId.toString()]);
  if (tenantProfile?._id && typeof tenantProfile._id.toString === "function") {
    ids.add(tenantProfile._id.toString());
  }

  return {
    tenantProfile,
    tenantUserId,
    tenantIdentityIds: [...ids].map((id) =>
      Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : syntheticId
    ),
  };
}

/**
 * The ids to match against in a tenant-scoped query. Falls back to the bare
 * user id when no identity context was resolved (e.g. a route that hasn't
 * called resolveTenantIdentityContext). Centralizes the "match every identity
 * id" pattern so read routes don't each re-derive it — the drift itself
 * (Payment/Invoice.tenantId sometimes User._id, sometimes Tenant-profile._id)
 * still needs a write-path fix; this only stops the read-side workaround from
 * being duplicated per route.
 */
export function tenantScopeIds(
  identityIds: Types.ObjectId[] | null | undefined,
  userId: string
): Types.ObjectId[] {
  return identityIds?.length ? identityIds : [new Types.ObjectId(userId)];
}

/**
 * Whether `candidateId` (typically a populated ref's _id, as a string) belongs
 * to the tenant's identity set — the ownership-check counterpart of
 * tenantScopeIds, for routes that check "is this record mine?" rather than
 * building a Mongoose `$in` query.
 */
export function isOwnedTenantId(
  candidateId: string | null | undefined,
  identityIds: { toString(): string }[] | null | undefined,
  userId: string
): boolean {
  if (!candidateId) return false;
  const owned = new Set((identityIds ?? []).map((id) => id.toString()));
  owned.add(userId);
  return owned.has(candidateId);
}
