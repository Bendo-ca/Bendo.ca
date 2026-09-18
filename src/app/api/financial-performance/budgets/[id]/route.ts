import { NextRequest } from "next/server";
import { z } from "zod";
import { FinancialBudget, FinancialCategory } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { requirePropertyAccess, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { toMinorUnits } from "@/lib/finance/money";

const lineSchema = z.object({ categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/), monthly: z.array(z.coerce.number().min(0)).length(12), notes: z.string().trim().max(500).optional() });
const schema = z.object({ name: z.string().trim().min(1).max(160), notes: z.string().trim().max(2000).optional(), lines: z.array(lineSchema).max(500) });

export const PUT = withPermissionAndDB("financial_budget_manage")(async (user: AuthenticatedAccessUser, request: NextRequest, context: { params: Promise<{ id: string }> }) => {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid budget", 400);
    const { id } = await context.params;
    const budget = await FinancialBudget.findOne({ _id: id, organizationKey: SINGLE_COMPANY_KEY });
    if (!budget) return createErrorResponse("Budget not found", 404);
    if (budget.propertyId) await requirePropertyAccess(user, String(budget.propertyId));
    else if (!user.isAdmin) return createErrorResponse("Portfolio budget access is required", 403);
    if (budget.status !== "draft") return createErrorResponse("Only draft budgets can be edited", 409);
    const ids = [...new Set(parsed.data.lines.map((line) => line.categoryId))];
    const categories = await FinancialCategory.find({ _id: { $in: ids }, organizationKey: SINGLE_COMPANY_KEY, active: true }).lean();
    if (categories.length !== ids.length) return createErrorResponse("One or more budget categories are invalid", 400);
    const categoryMap = new Map(categories.map((category) => [String(category._id), category.classification]));
    budget.name = parsed.data.name;
    budget.notes = parsed.data.notes;
    budget.lines = parsed.data.lines.map((line) => ({ categoryId: line.categoryId as never, classification: categoryMap.get(line.categoryId)!, monthlyMinor: line.monthly.map((amount) => Number(toMinorUnits(amount))), notes: line.notes }));
    await budget.save();
    return createSuccessResponse(budget, "Budget saved");
  } catch (error) { return handleApiError(error); }
});
