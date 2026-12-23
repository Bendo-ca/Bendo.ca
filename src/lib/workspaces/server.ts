import "server-only";

import mongoose from "mongoose";
import { cookies } from "next/headers";
import Organization from "@/models/Organization";
import OrganizationMember from "@/models/OrganizationMember";
import type { PropertySector } from "./catalog";
import { canSelectWorkspace, parseWorkspaceCookie, workspaceCookieValue } from "./selection";

export const ACTIVE_WORKSPACE_COOKIE = "bendo-active-workspace";

export type AccessibleWorkspace = {
  organizationId: string;
  organizationName: string;
  sector: PropertySector;
  sectorLabel: string;
};

export async function listAccessibleWorkspaces(userId: string): Promise<AccessibleWorkspace[]> {
  if (mongoose.connection.readyState !== 1) return [];
  const memberships = await OrganizationMember.find({ userId, isActive: true })
    .populate({ path: "organizationId", match: { status: "active" }, select: "name enabledSectors" })
    .lean();
  const { SECTOR_DETAILS } = await import("./catalog");
  return memberships.flatMap((member) => {
    const organization = member.organizationId as unknown as { _id?: mongoose.Types.ObjectId; name?: string; enabledSectors?: PropertySector[] } | null;
    if (!organization?._id || !organization.name) return [];
    return (organization.enabledSectors ?? [])
      .filter((sector) => member.allowedSectors.includes(sector))
      .map((sector) => ({
        organizationId: String(organization._id),
        organizationName: organization.name!,
        sector,
        sectorLabel: SECTOR_DETAILS[sector].label,
      }));
  });
}

export async function getActiveWorkspace(userId: string): Promise<AccessibleWorkspace | null> {
  const selected = parseWorkspaceCookie((await cookies()).get(ACTIVE_WORKSPACE_COOKIE)?.value);
  const workspaces = await listAccessibleWorkspaces(userId);
  if (selected) {
    const matching = workspaces.find((workspace) => workspace.organizationId === selected.organizationId && workspace.sector === selected.sector);
    if (matching) return matching;
  }
  return workspaces[0] ?? null;
}

export async function setActiveWorkspace(userId: string, organizationId: string, sector: PropertySector): Promise<AccessibleWorkspace | null> {
  const workspaces = await listAccessibleWorkspaces(userId);
  const workspace = workspaces.find((item) => item.organizationId === organizationId && item.sector === sector) ?? null;
  if (!workspace) return null;
  (await cookies()).set(ACTIVE_WORKSPACE_COOKIE, workspaceCookieValue(organizationId, sector), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return workspace;
}

export { canSelectWorkspace };
