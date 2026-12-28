import type { NextRequest } from "next/server";
import { createErrorResponse } from "@/lib/api-utils";
import { findAction, outcomeToResponse } from "@/lib/sectors/actions";
import { getSectorProfile } from "@/lib/sectors/profiles";
import { isPropertySector } from "@/lib/platform/catalog";
import { denialResponse, resolveSectorAccess } from "@/lib/platform/sector-access-server";
import { withAccessAndDB, handleApiError, type AuthenticatedAccessUser } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/** Actions propres à un secteur (facturation du mois, rapprochement, audit de nuit…). Le rôle exigé dépend de l'action. */
export const POST = withAccessAndDB({})(async (
  user: AuthenticatedAccessUser,
  request: NextRequest,
  routeContext: { params?: Promise<Record<string, string | string[]>> },
) => {
  try {
    const params = (await routeContext?.params) ?? {};
    const sector = Array.isArray(params.sector) ? params.sector[0] : params.sector;
    const actionId = Array.isArray(params.action) ? params.action[0] : params.action;
    if (!isPropertySector(sector) || !actionId) return createErrorResponse("not_found", 404);
    const profile = getSectorProfile(sector);
    const action = findAction(sector, actionId);
    if (!profile || !action) return createErrorResponse("not_found", 404);

    const access = await resolveSectorAccess(user, sector, action.area, action.level);
    if (!access.ok) return denialResponse(access.reason);

    const body: unknown = await request.json().catch(() => ({}));
    const input = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
    return outcomeToResponse(await action.run(access.context, profile, input));
  } catch (error) {
    return handleApiError(error);
  }
});
