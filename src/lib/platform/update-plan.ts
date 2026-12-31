import { NextRequest } from "next/server";
import { canManagePlatformPlans } from "@/lib/platform/hq-access";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
} from "@/lib/api-utils";
import Organization from "@/models/Organization";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory, AuditSeverity } from "@/models/AuditLog";
import {
  describeOrganizationPlan,
  parsePlanUpdate,
} from "@/lib/platform/plan-admin";

export async function updatePlatformPlan(
  user: AuthenticatedAccessUser,
  request: NextRequest,
  organizationId: unknown,
  plan: unknown,
  extraSectorSlots: unknown,
) {
  if (!canManagePlatformPlans(user, process.env.BENDO_HQ_OWNER_IDS))
    return createErrorResponse(
      "Only a Bendo administrator can change a plan",
      403,
    );
  try {
    const parsed = parsePlanUpdate(organizationId, plan, extraSectorSlots);
    if (!parsed.ok) return createErrorResponse(parsed.message, 400);

    const planUpdate = parsed.value;
    return await Organization.db.transaction(async (session) => {
      const before = await Organization.findById(
        planUpdate.organizationId,
      ).session(session);
      if (!before) return createErrorResponse("Organization not found", 404);
      const previous = describeOrganizationPlan(before);

      before.plan = planUpdate.plan;
      if (planUpdate.extraSectorSlots !== undefined)
        before.extraSectorSlots = planUpdate.extraSectorSlots;
      await before.save({ session });
      const next = describeOrganizationPlan(before);

      await auditService.logEvent(
        {
          category: AuditCategory.SYSTEM_CONFIGURATION,
          action: AuditAction.UPDATE,
          severity: AuditSeverity.MEDIUM,
          description: `Changed plan of organization ${before.name}: ${previous.plan} → ${next.plan}`,
          resourceType: "organization",
          resourceId: String(before._id),
          resourceName: before.name,
          oldValues: {
            plan: previous.plan,
            extraSectorSlots: previous.extraSectorSlots,
          },
          newValues: {
            plan: next.plan,
            extraSectorSlots: next.extraSectorSlots,
          },
          tags: ["organization", "plan"],
        },
        auditService.extractContextFromRequest(request, user),
        session,
      );
      return createSuccessResponse(next, "Plan updated");
    });
  } catch (error) {
    return handleApiError(error, "Failed to update the plan");
  }
}
