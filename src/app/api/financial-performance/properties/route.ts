import { Property } from "@/models";
import { createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { resolvePropertyScope } from "@/lib/finance/access";

export const GET = withPermissionAndDB(["financial_property_view", "financial_management", "financial_reports"])(
  async (user: AuthenticatedAccessUser) => {
    try {
      const propertyIds = await resolvePropertyScope(user);
      const properties = await Property.find({ _id: { $in: propertyIds }, deletedAt: null })
        .select("name address units._id units.unitNumber")
        .sort({ name: 1 })
        .lean();
      return createSuccessResponse(properties, "Authorized financial properties retrieved");
    } catch (error) {
      return handleApiError(error);
    }
  },
);
