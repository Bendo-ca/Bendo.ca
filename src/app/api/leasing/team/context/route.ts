import { createErrorResponse, createSuccessResponse, handleApiError, withDatabase } from "@/lib/api-utils";
import { getLeasingAccess } from "@/lib/leasing/access";
import { LeasingAgentProfile, Property, User } from "@/models";

export const GET = withDatabase(async () => {
  try {
    const access = await getLeasingAccess();
    if (!access?.isOwnerOrManager) return createErrorResponse("Only an owner or property manager can manage a leasing team", 403);
    const propertyQuery = access.user.role === "admin" ? {} : { $or: [{ ownerId: access.user.id }, { managerId: access.user.id }] };
    const [properties, profiles] = await Promise.all([
      Property.find(propertyQuery).select("name address status").sort({ name: 1 }).lean(),
      LeasingAgentProfile.find({ status: "active" }).populate("userId", "firstName lastName email").sort({ displayName: 1 }).lean(),
    ]);
    return createSuccessResponse({ properties, agents: profiles.map((profile: any) => ({ id: profile.userId?._id || profile.userId, name: profile.displayName || `${profile.userId?.firstName || ""} ${profile.userId?.lastName || ""}`.trim(), email: profile.userId?.email || "", status: profile.status, verificationStatus: profile.verificationStatus })) });
  } catch (error) { return handleApiError(error); }
});
