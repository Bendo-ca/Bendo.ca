import Role from "@/models/Role";
import { UserRole } from "@/types";
import { createAccessProfile } from "@/lib/permissions-manager";
import mongoose from "mongoose";

/** Database-aware tenant population, including aliases and custom roles. */
export async function buildTenantServerBaseQuery(): Promise<
  Record<string, unknown>
> {
  const roleNames = new Set<string>([UserRole.TENANT, "renter", "resident", "TENANT"]);

  if (mongoose.connection.readyState === 1) {
    try {
      const customRoles = await Role.find({ isActive: true, deletedAt: null })
        .select("name permissions")
        .lean();

      for (const role of customRoles) {
        if (createAccessProfile(role.name, role.permissions).isTenant) {
          roleNames.add(role.name);
        }
      }
    } catch (e) {}
  }

  return { role: { $in: [...roleNames] }, deletedAt: null };
}
