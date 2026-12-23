import { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, type AuthenticatedAccessUser, withAccessAndDB } from "@/lib/api-utils";
import Organization from "@/models/Organization";
import OrganizationMember from "@/models/OrganizationMember";
import { isPropertySector, uniqueSectors } from "@/lib/workspaces/catalog";
import { getActiveWorkspace, listAccessibleWorkspaces, setActiveWorkspace } from "@/lib/workspaces/server";

export const dynamic = "force-dynamic";

export const GET = withAccessAndDB({})(async (user: AuthenticatedAccessUser) => {
  const [workspaces, activeWorkspace] = await Promise.all([
    listAccessibleWorkspaces(user.id),
    getActiveWorkspace(user.id),
  ]);
  return createSuccessResponse({ workspaces, activeWorkspace, setupRequired: workspaces.length === 0 });
});

export const POST = withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") return createErrorResponse("A workspace action is required", 400);

  if (body.action === "select") {
    if (typeof body.organizationId !== "string" || !isPropertySector(body.sector)) {
      return createErrorResponse("Invalid workspace selection", 400);
    }
    const workspace = await setActiveWorkspace(user.id, body.organizationId, body.sector);
    return workspace
      ? createSuccessResponse({ activeWorkspace: workspace })
      : createErrorResponse("Workspace access was denied", 403);
  }

  if (body.action === "create") {
    if (!user.isManager && !user.isAdmin) return createErrorResponse("Only organization managers can create a workspace", 403);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const countryCode = typeof body.countryCode === "string" ? body.countryCode.trim().toUpperCase() : "CA";
    const baseCurrency = typeof body.baseCurrency === "string" ? body.baseCurrency.trim().toUpperCase() : "CAD";
    const sectors = uniqueSectors(body.sectors);
    if (name.length < 2 || name.length > 160) return createErrorResponse("Organization name must be between 2 and 160 characters", 400);
    if (!/^[A-Z]{2}$/.test(countryCode) || !/^[A-Z]{3}$/.test(baseCurrency) || sectors.length === 0) {
      return createErrorResponse("Provide a country, currency, and at least one valid property sector", 400);
    }
    const organization = await Organization.create({ name, countryCode, baseCurrency, enabledSectors: sectors });
    await OrganizationMember.create({ organizationId: organization._id, userId: user.id, role: user.role, allowedSectors: sectors });
    const workspace = await setActiveWorkspace(user.id, String(organization._id), sectors[0]);
    return createSuccessResponse({ organizationId: String(organization._id), activeWorkspace: workspace }, "Organization workspace created", 201);
  }

  return createErrorResponse("Unsupported workspace action", 400);
});
