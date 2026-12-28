import type { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse } from "@/lib/api-utils";
import { withSectorAccess } from "@/lib/platform/sector-access-server";
import { loadDashboardInput } from "@/lib/sectors/actions";
import { computeDashboard } from "@/lib/sectors/dashboard";
import { getSectorProfile } from "@/lib/sectors/profiles";
import { parseDateOnly } from "@/lib/sectors/validation";

export const dynamic = "force-dynamic";

/** Indicateurs du secteur. L'accès (organisation, secteur, abonnement, rôle) est vérifié par withSectorAccess. */
export const GET = withSectorAccess("reporting", "read")(async (ctx, request: NextRequest) => {
  const profile = getSectorProfile(ctx.sector);
  if (!profile) return createErrorResponse("sector_uses_original_screens", 404);
  const asOf = parseDateOnly(request.nextUrl.searchParams.get("asOf")) ?? new Date();
  const input = await loadDashboardInput(ctx, profile, asOf, request.nextUrl.searchParams.get("propertyId"));
  const { truncated, ...rest } = input;
  return createSuccessResponse({ ...computeDashboard(rest), truncated, role: ctx.role, organizationId: ctx.organizationId, organizationName: ctx.organizationName, plan: ctx.plan });
});
