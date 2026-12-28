import { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, type AuthenticatedAccessUser, withAccessAndDB } from "@/lib/api-utils";
import Organization from "@/models/Organization";
import OrganizationMember from "@/models/OrganizationMember";
import ModuleEntitlement from "@/models/ModuleEntitlement";
import { MODULE_CATALOG, isPropertySector, type ModuleId, type PropertySector } from "@/lib/platform/catalog";
import { getActiveWorkspace, listWorkspacesForUser, selectWorkspace } from "@/lib/platform/workspace-server";

export const dynamic = "force-dynamic";

const DEFAULT_CORE_MODULES = MODULE_CATALOG
  .filter((module) => module.availability === "available" && !module.id.endsWith("_operations"))
  .map((module) => module.id);

function uniqueSectors(value: unknown): PropertySector[] {
  return Array.isArray(value) ? [...new Set(value.filter(isPropertySector))] : [];
}

function defaultModules(sectors: readonly PropertySector[]): ModuleId[] {
  const modules = [...DEFAULT_CORE_MODULES];
  if (sectors.includes("residential")) modules.push("residential_operations");
  return modules;
}

export const GET = withAccessAndDB({})(async (user: AuthenticatedAccessUser) => {
  const [workspaces, activeWorkspace] = await Promise.all([listWorkspacesForUser(user.id), getActiveWorkspace(user.id)]);
  return createSuccessResponse({ workspaces, activeWorkspace, setupRequired: workspaces.length === 0 });
});

export const POST = withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") return createErrorResponse("A workspace action is required", 400);

  if (body.action === "select") {
    if (typeof body.organizationId !== "string" || !isPropertySector(body.sector)) return createErrorResponse("Invalid workspace selection", 400);
    const activeWorkspace = await selectWorkspace(user.id, body.organizationId, body.sector);
    return activeWorkspace ? createSuccessResponse({ activeWorkspace }) : createErrorResponse("Workspace access was denied", 403);
  }

  if (body.action === "create") {
    if (!user.isManager && !user.isAdmin) return createErrorResponse("Only organization managers can create a workspace", 403);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const countryCode = typeof body.countryCode === "string" ? body.countryCode.trim().toUpperCase() : "CA";
    const baseCurrency = typeof body.baseCurrency === "string" ? body.baseCurrency.trim().toUpperCase() : "CAD";
    const sectors = uniqueSectors(body.sectors);
    if (name.length < 2 || name.length > 160) return createErrorResponse("Organization name must be between 2 and 160 characters", 400);
    if (!/^[A-Z]{2}$/.test(countryCode) || !/^[A-Z]{3}$/.test(baseCurrency) || sectors.length === 0) return createErrorResponse("Provide a country, currency, and at least one valid property sector", 400);
    if (sectors.some((sector) => sector !== "residential")) return createErrorResponse("Only residential workspaces are currently available", 400);

    const modules = defaultModules(sectors);
    const organization = await Organization.create({ name, countryCode, baseCurrency, enabledSectors: sectors, enabledModules: modules });
    try {
      await OrganizationMember.create({ organizationId: organization._id, userId: user.id, role: user.role, allowedSectors: sectors });
      await ModuleEntitlement.insertMany(modules.map((moduleId) => ({ organizationId: organization._id, moduleId, source: "manual", enabled: true })));
    } catch (error) {
      // No legacy record is touched: compensate only the organization being created.
      await Promise.allSettled([
        OrganizationMember.deleteMany({ organizationId: organization._id }),
        ModuleEntitlement.deleteMany({ organizationId: organization._id }),
        Organization.deleteOne({ _id: organization._id }),
      ]);
      throw error;
    }
    const activeWorkspace = await selectWorkspace(user.id, String(organization._id), sectors[0]);
    return createSuccessResponse({ organizationId: String(organization._id), activeWorkspace }, "Organization workspace created", 201);
  }

  return createErrorResponse("Unsupported workspace action", 400);
});
