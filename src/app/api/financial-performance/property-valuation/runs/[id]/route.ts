import {
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { getAuthorizedValuationRun } from "@/lib/services/property-valuation.service";

export const dynamic = "force-dynamic";

export const GET = withPermissionAndDB(
  ["financial_property_view", "financial_reports"],
  { roles: ["admin", "manager"] },
)(async (user: AuthenticatedAccessUser, _request: Request, context: { params: Promise<{ id: string }> }) => {
  try {
    const { id } = await context.params;
    const run = await getAuthorizedValuationRun(user, id);
    return createSuccessResponse(run, "Property valuation run retrieved");
  } catch (error) {
    return handleApiError(error);
  }
});
