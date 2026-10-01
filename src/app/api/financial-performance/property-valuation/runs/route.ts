import { PropertyValuationRun } from "@/models";
import {
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";

export const dynamic = "force-dynamic";

export const GET = withPermissionAndDB(
  ["financial_property_view", "financial_reports"],
  { roles: ["admin", "manager"] },
)(async (user: AuthenticatedAccessUser) => {
  try {
    const propertyIds = await resolvePropertyScope(user);
    const runs = await PropertyValuationRun.find({
      organizationKey: SINGLE_COMPANY_KEY,
      propertyId: { $in: propertyIds },
    })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();
    return createSuccessResponse(runs, "Property valuation runs retrieved");
  } catch (error) {
    return handleApiError(error);
  }
});
