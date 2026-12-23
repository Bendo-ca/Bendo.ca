import "server-only";

import ModuleEntitlement from "@/models/ModuleEntitlement";
import type { ModuleId } from "./catalog";
import { activeEntitlementFor, type EntitlementRecord } from "./entitlements";

/**
 * Reads the persisted organization entitlement. Future route handlers must
 * combine this with membership, sector, country, and role checks.
 */
export async function getActiveOrganizationEntitlement(
  organizationId: string,
  moduleId: ModuleId,
  now: Date = new Date(),
): Promise<EntitlementRecord | null> {
  const records = await ModuleEntitlement.find({ organizationId, moduleId, enabled: true })
    .select("moduleId source enabled expiresAt")
    .lean();
  return activeEntitlementFor(records, moduleId, now);
}
