import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { FinancialBudget } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { requirePropertyAccess, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory } from "@/models/AuditLog";

type RouteContext = { params: Promise<{ id: string }> };

export const POST = withPermissionAndDB("financial_budget_manage")(
  async (user: AuthenticatedAccessUser, request: NextRequest, context: RouteContext) => {
    try {
      if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
      const { id } = await context.params;
      if (!Types.ObjectId.isValid(id)) return createErrorResponse("Budget not found", 404);
      const budget = await FinancialBudget.findOne({ _id: id, organizationKey: SINGLE_COMPANY_KEY });
      if (!budget) return createErrorResponse("Budget not found", 404);
      if (budget.propertyId) await requirePropertyAccess(user, String(budget.propertyId));
      else if (!user.isAdmin) return createErrorResponse("Portfolio budget access denied", 403);
      if (budget.status !== "draft") return createErrorResponse("Only draft budgets can be approved", 409);
      await FinancialBudget.updateMany(
        { organizationKey: SINGLE_COMPANY_KEY, propertyId: budget.propertyId, year: budget.year, status: "approved", _id: { $ne: budget._id } },
        { $set: { status: "archived" } },
      );
      budget.status = "approved";
      budget.approvedBy = new Types.ObjectId(user.id);
      budget.approvedAt = new Date();
      await budget.save();
      await auditService.logEvent(
        {
          category: AuditCategory.FINANCIAL_MANAGEMENT,
          action: AuditAction.APPROVE,
          description: "Financial budget approved",
          resourceType: "financial_budget",
          resourceId: String(budget._id),
          newValues: budget.toObject(),
          tags: ["financial", "budget", "approval"],
        },
        auditService.extractContextFromRequest(request, user),
      );
      return createSuccessResponse(budget, "Budget approved");
    } catch (error) {
      return handleApiError(error);
    }
  },
);
