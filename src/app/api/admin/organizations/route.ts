import { NextRequest } from "next/server";
import { canManagePlatformPlans } from "@/lib/platform/hq-access";
import { createErrorResponse, createSuccessResponse, handleApiError, withAccessAndDB, type AuthenticatedAccessUser } from "@/lib/api-utils";
import Organization from "@/models/Organization";
import OrganizationMember from "@/models/OrganizationMember";
import { describeOrganizationPlan } from "@/lib/platform/plan-admin";

export const dynamic = "force-dynamic";

const LIST_LIMIT = 200;

/** Liste des organisations avec leur abonnement. Réservé aux administrateurs de la plateforme. */
export const GET = withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  if (!canManagePlatformPlans(user, process.env.BENDO_HQ_OWNER_IDS)) return createErrorResponse("Only a Bendo administrator can list organizations", 403);
  try {
    const search = (request.nextUrl.searchParams.get("search") ?? "").trim().slice(0, 80);
    const filter = search ? { name: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } } : {};
    const organizations = await Organization.find(filter).sort({ name: 1 }).limit(LIST_LIMIT).lean();
    const members = await OrganizationMember.aggregate([
      { $match: { organizationId: { $in: organizations.map((organization) => organization._id) }, isActive: true } },
      { $group: { _id: "$organizationId", count: { $sum: 1 } } },
    ]);
    const memberCount = new Map(members.map((entry) => [String(entry._id), entry.count as number]));
    return createSuccessResponse(
      organizations.map((organization) => ({
        ...describeOrganizationPlan(organization),
        memberCount: memberCount.get(String(organization._id)) ?? 0,
        status: organization.status,
        createdAt: organization.createdAt,
      })),
    );
  } catch (error) {
    return handleApiError(error, "Failed to list organizations");
  }
});
