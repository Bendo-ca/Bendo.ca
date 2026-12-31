import { isPropertySector, type PropertySector } from "./catalog";
import { isOrgRole, type OrgRole } from "./access";
import { EMAIL_PATTERN } from "@/lib/validation-email";

export type MemberInput = {
  email: string;
  role: OrgRole;
  sectors: PropertySector[];
  assignedPropertyIds: string[];
};

const OBJECT_ID = /^[a-f\d]{24}$/i;

/** Valide une invitation de membre. Les secteurs sont limités à ceux que l'organisation a ouverts. */
export function parseMemberInput(
  body: Record<string, unknown>,
  organizationSectors: readonly PropertySector[],
): { ok: true; value: MemberInput } | { ok: false; error: string } {
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) return { ok: false, error: "invalid_email" };
  if (!isOrgRole(body.role) || body.role === "org_owner") return { ok: false, error: "invalid_role" };

  let sectors: PropertySector[] = [...organizationSectors];
  if (body.sectors !== undefined) {
    if (!Array.isArray(body.sectors) || body.sectors.length === 0 || !body.sectors.every(isPropertySector)) return { ok: false, error: "invalid_sectors" };
    sectors = [...new Set(body.sectors as PropertySector[])];
    if (!sectors.every((sector) => organizationSectors.includes(sector))) return { ok: false, error: "sector_not_enabled" };
  }

  let assignedPropertyIds: string[] = [];
  if (body.assignedPropertyIds !== undefined) {
    if (!Array.isArray(body.assignedPropertyIds) || body.assignedPropertyIds.length > 500 || !body.assignedPropertyIds.every((id) => typeof id === "string" && OBJECT_ID.test(id))) return { ok: false, error: "invalid_properties" };
    assignedPropertyIds = [...new Set(body.assignedPropertyIds as string[])];
  }
  if (["maintenance_technician", "owner_investor"].includes(body.role) && !assignedPropertyIds.length) return { ok: false, error: "invalid_properties" };
  return { ok: true, value: { email, role: body.role, sectors, assignedPropertyIds } };
}

export type MemberLite = { userId: string; role: string; isActive: boolean };

/** On ne retire pas son propre accès ni le dernier administrateur : l'organisation resterait sans responsable. */
export function canRemoveMember(
  members: readonly MemberLite[],
  targetUserId: string,
  actingUserId: string,
): { ok: true } | { ok: false; reason: "not_found" | "self" | "last_admin" } {
  const target = members.find((member) => member.userId === targetUserId && member.isActive);
  if (!target) return { ok: false, reason: "not_found" };
  if (targetUserId === actingUserId) return { ok: false, reason: "self" };
  if (target.role === "org_owner") return { ok: false, reason: "last_admin" };
  const admins = members.filter((member) => member.isActive && (member.role === "org_owner" || member.role === "org_admin" || member.role === "admin" || member.role === "manager"));
  const targetIsAdmin = target.role === "org_admin" || target.role === "admin" || target.role === "manager";
  if (targetIsAdmin && admins.length <= 1) return { ok: false, reason: "last_admin" };
  return { ok: true };
}
