import { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, handleApiError, withAccessAndDB, type AuthenticatedAccessUser } from "@/lib/api-utils";
import Organization from "@/models/Organization";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory, AuditSeverity } from "@/models/AuditLog";
import { describeOrganizationPlan, parsePlanUpdate } from "@/lib/platform/plan-admin";

export const dynamic = "force-dynamic";

/** Change l'abonnement et les places de secteur d'une organisation (facturation simulée : décision manuelle d'un administrateur). */
export const PATCH = withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest, context: { params: Promise<{ id: string }> }) => {
  if (!user.isAdmin) return createErrorResponse("Only a Bendo administrator can change a plan", 403);
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = parsePlanUpdate(id, body?.plan, body?.extraSectorSlots);
    if (!parsed.ok) return createErrorResponse(parsed.message, 400);

    const before = await Organization.findById(parsed.value.organizationId);
    if (!before) return createErrorResponse("Organization not found", 404);
    const previous = describeOrganizationPlan(before);

    before.plan = parsed.value.plan;
    if (parsed.value.extraSectorSlots !== undefined) before.extraSectorSlots = parsed.value.extraSectorSlots;
    await before.save();
    const next = describeOrganizationPlan(before);

    try {
      await auditService.logEvent(
        {
          category: AuditCategory.SYSTEM_CONFIGURATION,
          action: AuditAction.UPDATE,
          severity: AuditSeverity.MEDIUM,
          description: `Changed plan of organization ${before.name}: ${previous.plan} → ${next.plan}`,
          resourceType: "organization",
          resourceId: String(before._id),
          resourceName: before.name,
          oldValues: { plan: previous.plan, extraSectorSlots: previous.extraSectorSlots },
          newValues: { plan: next.plan, extraSectorSlots: next.extraSectorSlots },
          tags: ["organization", "plan"],
        },
        auditService.extractContextFromRequest(request, user),
      );
    } catch (error) {
      console.error("Plan change was saved but its audit entry could not be written", error);
    }
    return createSuccessResponse(next, "Plan updated");
  } catch (error) {
    return handleApiError(error, "Failed to update the plan");
  }
});
