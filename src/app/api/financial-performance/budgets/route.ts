import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { FinancialBudget, FinancialCategory } from "@/models";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { requirePropertyAccess, resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { toMinorUnits } from "@/lib/finance/money";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory } from "@/models/AuditLog";

const lineSchema = z.object({
  categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  monthly: z.array(z.coerce.number().min(0)).length(12),
  notes: z.string().trim().max(500).optional(),
});
const schema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  year: z.coerce.number().int().min(2000).max(2200),
  name: z.string().trim().min(1).max(160),
  currency: z.string().length(3),
  notes: z.string().trim().max(2000).optional(),
  lines: z.array(lineSchema).max(500).default([]),
});

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const requested = request.nextUrl.searchParams.get("propertyId");
      const scope = await resolvePropertyScope(user, requested ? [requested] : undefined);
      const budgets = await FinancialBudget.find({
        organizationKey: SINGLE_COMPANY_KEY,
        ...(requested ? { propertyId: { $in: scope } } : { $or: [{ propertyId: { $in: scope } }, { propertyId: { $exists: false } }] }),
      })
        .populate("propertyId", "name")
        .populate("lines.categoryId", "name code classification")
        .sort({ year: -1, propertyId: 1, version: -1 })
        .lean();
      return createSuccessResponse(budgets, "Budgets retrieved");
    } catch (error) {
      return handleApiError(error);
    }
  },
);

export const POST = withPermissionAndDB("financial_budget_manage")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
      const parsed = schema.safeParse(await request.json());
      if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid budget", 400);
      const data = parsed.data;
      const propertyId = data.propertyId ? await requirePropertyAccess(user, data.propertyId) : undefined;
      if (!propertyId && !user.isAdmin) return createErrorResponse("Portfolio budgets require portfolio access", 403);
      const categoryIds = data.lines.map((line) => line.categoryId);
      const categories = await FinancialCategory.find({
        _id: { $in: categoryIds },
        organizationKey: SINGLE_COMPANY_KEY,
        active: true,
      }).lean();
      if (categories.length !== new Set(categoryIds).size) return createErrorResponse("One or more budget categories are invalid", 400);
      const categoryMap = new Map(categories.map((category) => [String(category._id), category]));
      const latest = await FinancialBudget.findOne({ organizationKey: SINGLE_COMPANY_KEY, propertyId, year: data.year }).sort({ version: -1 }).select("version").lean();
      const budget = await FinancialBudget.create({
        organizationKey: SINGLE_COMPANY_KEY,
        propertyId,
        year: data.year,
        name: data.name,
        version: (latest?.version || 0) + 1,
        status: "draft",
        currency: data.currency.toUpperCase(),
        notes: data.notes,
        lines: data.lines.map((line) => ({
          categoryId: line.categoryId,
          classification: categoryMap.get(line.categoryId)!.classification,
          monthlyMinor: line.monthly.map((amount) => Number(toMinorUnits(amount))),
          notes: line.notes,
        })),
        createdBy: user.id,
      });
      await auditService.logEvent(
        {
          category: AuditCategory.FINANCIAL_MANAGEMENT,
          action: AuditAction.CREATE,
          description: "Financial budget created",
          resourceType: "financial_budget",
          resourceId: String(budget._id),
          newValues: budget.toObject(),
          tags: ["financial", "budget"],
        },
        auditService.extractContextFromRequest(request, user),
      );
      return createSuccessResponse(budget, "Budget created", 201);
    } catch (error) {
      return handleApiError(error);
    }
  },
);
