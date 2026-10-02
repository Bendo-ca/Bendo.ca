import { NextRequest } from "next/server";
import {
  createErrorResponse,
  createSuccessResponse,
  AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory, AuditSeverity } from "@/models/AuditLog";
import { Property, QuebecFinancialProfile } from "@/models";

export const POST = withPermissionAndDB("system_settings")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const body = await request.json().catch(() => null);
  const action = body?.action;
  const context = auditService.extractContextFromRequest(request, user);

  if (action === "backfill_quebec_address_defaults") {
    const result = await Property.updateMany(
      {
        deletedAt: null,
        $or: [
          { "address.country": { $exists: false } },
          { "address.country": "" },
          { "address.province": { $exists: false } },
          { "address.province": "" },
        ],
      },
      {
        $set: {
          "address.country": "Canada",
          "address.province": "QC",
        },
      }
    );

    await auditService.logEvent(
      {
        category: AuditCategory.SYSTEM_CONFIGURATION,
        action: AuditAction.BULK_UPDATE,
        severity: AuditSeverity.MEDIUM,
        description: "Backfilled Quebec address defaults on incomplete properties",
        details: { matched: result.matchedCount, modified: result.modifiedCount },
        tags: ["data_quality", "repair", "quebec"],
      },
      context
    );

    return createSuccessResponse({
      matched: result.matchedCount,
      modified: result.modifiedCount,
    });
  }

  if (action === "mark_quebec_profiles_for_review") {
    const result = await QuebecFinancialProfile.updateMany(
      {
        $or: [
          { taxClass: { $exists: false } },
          { taxClass: "needs_review" },
          { gstQstRegistrationStatus: { $exists: false } },
          { gstQstRegistrationStatus: "needs_review" },
        ],
      },
      {
        $set: {
          taxClass: "needs_review",
          gstQstRegistrationStatus: "needs_review",
        },
      }
    );

    await auditService.logEvent(
      {
        category: AuditCategory.COMPLIANCE,
        action: AuditAction.CLASSIFY,
        severity: AuditSeverity.MEDIUM,
        description: "Marked Quebec compliance profiles for review",
        details: { matched: result.matchedCount, modified: result.modifiedCount },
        tags: ["data_quality", "compliance", "quebec"],
      },
      context
    );

    return createSuccessResponse({
      matched: result.matchedCount,
      modified: result.modifiedCount,
    });
  }

  return createErrorResponse("Unsupported data-quality action", 400);
});
