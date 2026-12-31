type Principal = {
  id: string;
  isActive: boolean;
  role: string;
  originalRole?: string;
};

// Organization membership, email addresses and editable role permissions
// cannot confer platform ownership. Only server configuration can enroll IDs.
export function isHqOwner(user: Principal, configured: string | undefined) {
  if (
    !user.isActive ||
    (user.originalRole ?? user.role) !== "admin" ||
    !configured
  )
    return false;
  const ids = configured.split(",").map((id) => id.trim());
  return (
    ids.every((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id)) &&
    ids.includes(user.id)
  );
}

export function canManagePlatformPlans(
  user: Principal & { originalRole: string; isAdmin: boolean },
  configured: string | undefined,
) {
  if (!user.isActive || !user.isAdmin || user.originalRole !== "admin")
    return false;
  return isHqOwner(user, configured);
}

// Require owner verification in addition to existing route permissions.
export function requiresPlatformOwner(
  path: string,
  permissions: readonly string[] = [],
) {
  return (
    /^\/api\/(admin|backups|public-site|audit|roles|sprints)(?:\/|$)/i.test(
      path,
    ) ||
    permissions.some((permission) =>
      [
        "system_settings",
        "role_management",
        "backup_restore",
        "audit_logs",
        "public_site_management",
      ].includes(permission),
    )
  );
}

export const STAFF_ROLES = [
  "platform_admin",
  "finance_admin",
  "support_admin",
  "engineering_admin",
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type PlatformRole = "platform_owner" | StaffRole;

// Only trusted server configuration binds a verified internal account to a duty.
export function platformRole(
  user: Principal,
  owners = process.env.BENDO_HQ_OWNER_IDS,
  staff = process.env.BENDO_HQ_STAFF_ROLES,
): PlatformRole | null {
  if (!user.isActive || (user.originalRole ?? user.role) !== "admin")
    return null;
  if (isHqOwner(user, owners)) return "platform_owner";
  if (
    !owners ||
    !owners.split(",").every((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id.trim()))
  )
    return null;
  try {
    const entries = JSON.parse(staff ?? "{}");
    if (
      !entries ||
      typeof entries !== "object" ||
      Array.isArray(entries) ||
      !Object.hasOwn(entries, user.id)
    )
      return null;
    const role = entries[user.id];
    return STAFF_ROLES.includes(role) ? role : null;
  } catch {
    return null;
  }
}
