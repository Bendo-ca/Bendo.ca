import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { FinancialEntry } from "@/models";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { requirePropertyAccess, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory } from "@/models/AuditLog";

type RouteContext = { params: Promise<{ id: string }> };

async function authorizedEntry(user: AuthenticatedAccessUser, id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  const entry = await FinancialEntry.findOne({ _id: id, organizationKey: SINGLE_COMPANY_KEY });
  if (!entry) return null;
  await requirePropertyAccess(user, String(entry.propertyId));
  return entry;
}

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(
  async (user: AuthenticatedAccessUser, _request: NextRequest, context: RouteContext) => {
    try {
      const entry = await authorizedEntry(user, (await context.params).id);
      if (!entry) return createErrorResponse("Financial transaction not found", 404);
      return createSuccessResponse(entry, "Financial transaction retrieved");
    } catch (error) {
      return handleApiError(error);
    }
  },
);

export const PATCH = withPermissionAndDB([
  "financial_transaction_approve",
  "financial_transaction_void",
])(
  async (user: AuthenticatedAccessUser, request: NextRequest, context: RouteContext) => {
    try {
      if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
      const entry = await authorizedEntry(user, (await context.params).id);
      if (!entry) return createErrorResponse("Financial transaction not found", 404);
      const { action, reason } = await request.json();
      const oldValues = entry.toObject();
      let auditAction: AuditAction;
      if (action === "approve" && entry.status === "draft") {
        entry.status = "approved";
        entry.approvedBy = new Types.ObjectId(user.id);
        entry.approvedAt = new Date();
        auditAction = AuditAction.APPROVE;
      } else if (action === "post" && entry.status === "approved") {
        entry.status = "posted";
        entry.postedAt = new Date();
        auditAction = AuditAction.POST;
      } else if (action === "void" && ["approved", "posted"].includes(entry.status)) {
        if (typeof reason !== "string" || reason.trim().length < 3) {
          return createErrorResponse("A reason is required to void a financial transaction", 400);
        }
        entry.status = "void";
        entry.voidedAt = new Date();
        entry.notes = [entry.notes, `Void reason: ${reason.trim()}`].filter(Boolean).join("\n");
        auditAction = AuditAction.VOID;
      } else {
        return createErrorResponse("The requested status change is not allowed", 409);
      }
      await entry.save();
      await auditService.logEvent(
        {
          category: AuditCategory.FINANCIAL_MANAGEMENT,
          action: auditAction,
          description: `Financial transaction ${action}`,
          resourceType: "financial_entry",
          resourceId: String(entry._id),
          oldValues,
          newValues: entry.toObject(),
          details: reason ? { reason } : undefined,
          tags: ["financial", "transaction", action],
        },
        auditService.extractContextFromRequest(request, user),
      );
      return createSuccessResponse(entry, `Financial transaction ${action}d`);
    } catch (error) {
      return handleApiError(error);
    }
  },
);
