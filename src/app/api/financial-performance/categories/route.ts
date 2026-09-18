import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { FinancialCategory } from "@/models";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { categorySchema } from "@/lib/finance/validation";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory } from "@/models/AuditLog";

export const GET = withPermissionAndDB(["financial_dashboard_view", "financial_management"])(
  async () => {
    const categories = await FinancialCategory.find({
      organizationKey: SINGLE_COMPANY_KEY,
      active: true,
    })
      .sort({ displayOrder: 1, name: 1 })
      .lean();
    return createSuccessResponse(categories, "Financial categories retrieved");
  },
);

export const POST = withPermissionAndDB("financial_category_manage")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      if (!Types.ObjectId.isValid(user.id)) {
        return createErrorResponse("Financial user identity is not linked", 409);
      }
      const parsed = categorySchema.safeParse(await request.json());
      if (!parsed.success) {
        return createErrorResponse(parsed.error.issues[0]?.message || "Invalid category", 400);
      }
      const category = await FinancialCategory.create({
        ...parsed.data,
        code: parsed.data.code.toUpperCase(),
        organizationKey: SINGLE_COMPANY_KEY,
        system: false,
        active: true,
        createdBy: Types.ObjectId.isValid(user.id) ? user.id : undefined,
      });
      await auditService.logEvent(
        {
          category: AuditCategory.FINANCIAL_MANAGEMENT,
          action: AuditAction.CREATE,
          description: "Financial category created",
          resourceType: "financial_category",
          resourceId: String(category._id),
          newValues: category.toObject(),
          tags: ["financial", "category"],
        },
        auditService.extractContextFromRequest(request, user),
      );
      return createSuccessResponse(category, "Financial category created", 201);
    } catch (error) {
      return handleApiError(error);
    }
  },
);
