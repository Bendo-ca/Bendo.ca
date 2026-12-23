import "server-only";

import mongoose from "mongoose";
import { cookies } from "next/headers";
import OrganizationMember from "@/models/OrganizationMember";
import { PROPERTY_SECTORS, type PropertySector } from "./catalog";
import { parseWorkspaceSelection, serializeWorkspaceSelection } from "./workspace-selection";

export const ACTIVE_WORKSPACE_COOKIE = "bendo-active-workspace";

export type Workspace = {
  organizationId: string;
  organizationName: string;
  sector: PropertySector;
};

export async function listWorkspacesForUser(userId: string): Promise<Workspace[]> {
  const memberships = await OrganizationMember.find({ userId, isActive: true })
    .populate({ path: "organizationId", match: { status: "active" }, select: "name enabledSectors" })
    .lean();

  return memberships.flatMap((membership) => {
    const organization = membership.organizationId as unknown as {
      _id?: mongoose.Types.ObjectId;
      name?: string;
      enabledSectors?: PropertySector[];
    } | null;
    if (!organization?._id || !organization.name) return [];
    return (organization.enabledSectors ?? [])
      .filter((sector): sector is PropertySector => (PROPERTY_SECTORS as readonly string[]).includes(sector) && membership.allowedSectors.includes(sector))
      .map((sector) => ({ organizationId: String(organization._id), organizationName: organization.name!, sector }));
  });
}

export async function getActiveWorkspace(userId: string): Promise<Workspace | null> {
  const selection = parseWorkspaceSelection((await cookies()).get(ACTIVE_WORKSPACE_COOKIE)?.value);
  const workspaces = await listWorkspacesForUser(userId);
  if (selection) {
    const selected = workspaces.find((workspace) => workspace.organizationId === selection.organizationId && workspace.sector === selection.sector);
    if (selected) return selected;
  }
  return workspaces[0] ?? null;
}

export async function selectWorkspace(userId: string, organizationId: string, sector: PropertySector): Promise<Workspace | null> {
  const selected = (await listWorkspacesForUser(userId)).find((workspace) => workspace.organizationId === organizationId && workspace.sector === sector) ?? null;
  if (!selected) return null;
  (await cookies()).set(ACTIVE_WORKSPACE_COOKIE, serializeWorkspaceSelection(organizationId, sector), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return selected;
}
