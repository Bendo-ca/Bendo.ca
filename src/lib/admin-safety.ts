/**
 * PropertyPro - Last-admin safety guard
 *
 * Prevents the system from being left with zero administrators. A role change,
 * deactivation, or deletion that would remove the final account capable of
 * managing roles must be blocked, otherwise nobody can recover the system.
 *
 * "Administrator" here means any account that can still administer the system:
 *   - a holder of the system ADMIN role (or any of its aliases), or
 *   - a holder of an active custom role that grants `role_management`.
 */

import { UserRole } from "@/types";
import { getSystemRoleAliases } from "@/lib/permissions-manager";
import { getMySqlPool } from "@/lib/mysql";
import { Role } from "@/models";
import type { RowDataPacket } from "mysql2/promise";

interface CountRow extends RowDataPacket {
  count: number;
}

interface IdRow extends RowDataPacket {
  id: string;
}

const RECOVERY_PERMISSION = "role_management";

/**
 * Whether a role (by its resolved permission set) keeps its holders capable of
 * administering the system — i.e. grants `role_management`. This is the SAME
 * definition getAdminRoleNames uses to count admins, so callers must gate the
 * last-admin guard on this, NOT on the broader AccessProfile.isAdmin (which is
 * also true for e.g. a user_management-only role that cannot manage roles).
 */
export function roleGrantsAdminRecovery(
  permissions: readonly string[] | null | undefined
): boolean {
  return Array.isArray(permissions) && permissions.includes(RECOVERY_PERMISSION);
}

/**
 * Every stored `role` string whose holders retain administrator capability:
 * system ADMIN aliases plus the names of active custom roles granting
 * `role_management`.
 */
export async function getAdminRoleNames(): Promise<string[]> {
  const names = new Set<string>(getSystemRoleAliases(UserRole.ADMIN));

  const adminCustomRoles = await Role.find({
    isActive: true,
    deletedAt: null,
    permissions: RECOVERY_PERMISSION,
  })
    .select("name")
    .lean();

  for (const role of adminCustomRoles) {
    if (role?.name) {
      names.add(String(role.name).toLowerCase());
    }
  }

  return [...names];
}

/**
 * Count of currently active administrators, optionally excluding a set of user
 * ids (the accounts about to be removed from the admin pool).
 */
export async function countActiveAdmins(excludeIds: string[] = []): Promise<number> {
  const adminRoleNames = await getAdminRoleNames();
  const placeholders = adminRoleNames.map(() => "?").join(", ");
  const excludePlaceholders = excludeIds.map(() => "?").join(", ");
  const params: Array<string> = [...adminRoleNames];

  let sql = `
    SELECT COUNT(*) AS count
    FROM users
    WHERE LOWER(role) IN (${placeholders})
      AND isActive = 1
      AND deletedAt IS NULL
  `;

  if (excludeIds.length > 0) {
    sql += ` AND id NOT IN (${excludePlaceholders})`;
    params.push(...excludeIds);
  }

  const [rows] = await getMySqlPool().execute<CountRow[]>(
    sql,
    params,
  );
  return Number(rows[0]?.count ?? 0);
}

/**
 * Whether at least one administrator account exists at all (active or not).
 * Used by the first-run bootstrap endpoint.
 */
export async function anyAdminExists(): Promise<boolean> {
  const adminRoleNames = await getAdminRoleNames();
  const placeholders = adminRoleNames.map(() => "?").join(", ");
  const [rows] = await getMySqlPool().execute<IdRow[]>(
    `
      SELECT id
      FROM users
      WHERE LOWER(role) IN (${placeholders})
        AND deletedAt IS NULL
      LIMIT 1
    `,
    adminRoleNames,
  );
  return rows.length > 0;
}

/**
 * True when applying an operation to `affectedUserIds` (demoting them off the
 * admin role, deactivating, or deleting them) would leave the system with zero
 * active administrators. Returns false when none of the affected users are
 * currently admins, so callers can invoke it unconditionally.
 */
export async function wouldRemoveLastAdmin(
  affectedUserIds: string[]
): Promise<boolean> {
  if (affectedUserIds.length === 0) {
    return false;
  }

  const adminRoleNames = await getAdminRoleNames();
  const rolePlaceholders = adminRoleNames.map(() => "?").join(", ");
  const idPlaceholders = affectedUserIds.map(() => "?").join(", ");

  const [affectedRows] = await getMySqlPool().execute<CountRow[]>(
    `
      SELECT COUNT(*) AS count
      FROM users
      WHERE id IN (${idPlaceholders})
        AND LOWER(role) IN (${rolePlaceholders})
        AND isActive = 1
        AND deletedAt IS NULL
    `,
    [...affectedUserIds, ...adminRoleNames],
  );

  const affectedAdminCount = Number(affectedRows[0]?.count ?? 0);

  // None of the affected users are administrators -> operation is always safe.
  if (affectedAdminCount === 0) {
    return false;
  }

  const [remainingRows] = await getMySqlPool().execute<CountRow[]>(
    `
      SELECT COUNT(*) AS count
      FROM users
      WHERE id NOT IN (${idPlaceholders})
        AND LOWER(role) IN (${rolePlaceholders})
        AND isActive = 1
        AND deletedAt IS NULL
    `,
    [...affectedUserIds, ...adminRoleNames],
  );

  return Number(remainingRows[0]?.count ?? 0) === 0;
}

/**
 * True when stripping recovery capability from a custom role — deactivating it,
 * soft-deleting it, or removing `role_management` from its permissions — would
 * leave the system with zero active administrators, because its active holders
 * are the last recovery admins. Callers should invoke this only when the role
 * currently grants `role_management` and the pending change would remove it.
 */
export async function deactivatingRoleRemovesLastAdmin(
  roleName: string
): Promise<boolean> {
  const [holders] = await getMySqlPool().execute<IdRow[]>(
    `
      SELECT id
      FROM users
      WHERE LOWER(role) = ?
        AND isActive = 1
        AND deletedAt IS NULL
    `,
    [String(roleName).toLowerCase()],
  );

  if (holders.length === 0) {
    return false;
  }

  return wouldRemoveLastAdmin(holders.map((holder) => holder.id));
}

export const LAST_ADMIN_ERROR =
  "This action would leave the system without an active administrator. Assign the Administrator role to another active user first.";

export const LAST_ADMIN_ROLE_ERROR =
  "This role holds the system's last administrator(s). Assign the Administrator role (or another role with role management) to an active user before changing it.";
