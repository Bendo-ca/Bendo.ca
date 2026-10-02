import { NextRequest } from "next/server";
import {
  createErrorResponse,
  createSuccessResponse,
  AuthenticatedAccessUser,
  isValidObjectId,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory, AuditSeverity } from "@/models/AuditLog";
import { User } from "@/models";
import { revokeAllUserSessions } from "@/lib/auth-credentials";
import { LAST_ADMIN_ERROR, wouldRemoveLastAdmin } from "@/lib/admin-safety";

export const POST = withPermissionAndDB("user_management")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const body = await request.json().catch(() => null);
  const action = body?.action;
  const targetUserId = String(body?.userId || "");

  if (!isValidObjectId(targetUserId)) {
    return createErrorResponse("Valid userId is required", 400);
  }

  if (targetUserId === user.id && ["suspend", "force_logout"].includes(action)) {
    return createErrorResponse("You cannot perform this action on yourself", 400);
  }

  const target = await User.findById(targetUserId).select("firstName lastName email role isActive");
  if (!target) return createErrorResponse("User not found", 404);

  const targetName =
    `${target.firstName ?? ""} ${target.lastName ?? ""}`.trim() || target.email;
  const context = auditService.extractContextFromRequest(request, user);

  if (action === "suspend") {
    if (await wouldRemoveLastAdmin([targetUserId])) {
      return createErrorResponse(LAST_ADMIN_ERROR, 409);
    }
    target.isActive = false;
    await target.save();
    await revokeAllUserSessions(targetUserId);
    await auditService.logEvent(
      {
        category: AuditCategory.USER_MANAGEMENT,
        action: AuditAction.UPDATE,
        severity: AuditSeverity.HIGH,
        description: `Suspended user: ${targetName}`,
        resourceType: "user",
        resourceId: targetUserId,
        resourceName: targetName,
        tags: ["admin_action", "suspend"],
      },
      context
    );
    return createSuccessResponse({ userId: targetUserId, status: "suspended" });
  }

  if (action === "reactivate") {
    target.isActive = true;
    await target.save();
    await auditService.logEvent(
      {
        category: AuditCategory.USER_MANAGEMENT,
        action: AuditAction.UPDATE,
        severity: AuditSeverity.MEDIUM,
        description: `Reactivated user: ${targetName}`,
        resourceType: "user",
        resourceId: targetUserId,
        resourceName: targetName,
        tags: ["admin_action", "reactivate"],
      },
      context
    );
    return createSuccessResponse({ userId: targetUserId, status: "active" });
  }

  if (action === "force_logout") {
    const revokedCount = await revokeAllUserSessions(targetUserId);
    await auditService.logEvent(
      {
        category: AuditCategory.SECURITY,
        action: AuditAction.LOGOUT,
        severity: AuditSeverity.HIGH,
        description: `Forced logout for user: ${targetName}`,
        resourceType: "user",
        resourceId: targetUserId,
        resourceName: targetName,
        details: { revokedCount },
        tags: ["admin_action", "force_logout"],
      },
      context
    );
    return createSuccessResponse({ userId: targetUserId, revokedCount });
  }

  if (action === "request_impersonation") {
    await auditService.logEvent(
      {
        category: AuditCategory.SECURITY,
        action: AuditAction.SUSPICIOUS_ACTIVITY,
        severity: AuditSeverity.HIGH,
        description: `Admin requested impersonation for user: ${targetName}`,
        resourceType: "user",
        resourceId: targetUserId,
        resourceName: targetName,
        details: {
          requestedMode: body?.mode || "view_as",
          enabled: false,
          reason:
            "Session switching is disabled until a signed impersonation session flow is implemented.",
        },
        tags: ["admin_action", "impersonation_request", "requires_approval"],
      },
      context
    );
    return createErrorResponse(
      "Impersonation request logged. Live session switching is disabled until the signed impersonation flow is enabled.",
      409
    );
  }

  return createErrorResponse("Unsupported admin action", 400);
});
