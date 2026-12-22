/**
 * Bendo - Expenses API Routes
 * GET /api/accounting/expenses - List expenses
 * POST /api/accounting/expenses - Create expense
 */

import { NextRequest } from "next/server";
import {
  withPermissionAndDB,
  createSuccessResponse as createApiSuccessResponse,
  createErrorResponse as createApiErrorResponse,
} from "@/lib/api-utils";
import { expenseService } from "@/lib/services/expense.service";
import { requirePropertyAccess, resolvePropertyScope } from "@/lib/finance/access";

function createSuccessResponse(
  data: any,
  message: string,
  pagination?: any,
  status: number = 200
) {
  return createApiSuccessResponse(data, message, pagination);
}

function createErrorResponse(message: string, status: number = 400) {
  return createApiErrorResponse(message, status, message);
}

/** Access errors thrown by the property scope keep their own status (403/404). */
function scopeFailure(error: unknown): { message: string; status: number } | null {
  if (error && typeof error === "object" && "statusCode" in error) {
    const status = Number((error as { statusCode: unknown }).statusCode);
    if (status === 400 || status === 403 || status === 404) {
      return { message: String((error as { message?: unknown }).message ?? "Access denied"), status };
    }
  }
  return null;
}

export const GET = withPermissionAndDB("financial_management")(
  async (user: any, request: NextRequest) => {
    try {
      const { searchParams } = new URL(request.url);
      const page = parseInt(searchParams.get("page") || "1");
      const limit = Math.min(parseInt(searchParams.get("limit") || "12"), 100);
      const search = (searchParams.get("search") || "").trim();
      const category = searchParams.get("category");
      const status = searchParams.get("status");
      const propertyId = searchParams.get("propertyId");
      const propertyScope = await resolvePropertyScope(
        user,
        propertyId ? [propertyId] : undefined,
      );
      const startDate = searchParams.get("startDate");
      const endDate = searchParams.get("endDate");
      const sortBy = searchParams.get("sortBy") || "date";
      const sortOrder =
        (searchParams.get("sortOrder") as "asc" | "desc") || "desc";

      // Get summary in parallel
      const includeSummary = searchParams.get("includeSummary") === "true";

      const result = await expenseService.listExpenses({
        page,
        limit,
        search: search || undefined,
        category: category || undefined,
        status: status || undefined,
        propertyId: propertyId || undefined,
        propertyIds: propertyScope.map(String),
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        sortBy,
        sortOrder,
      });

      let summary = undefined;
      if (includeSummary) {
        summary = await expenseService.getExpenseSummary(
          propertyId || undefined,
          propertyScope.map(String),
        );
      }

      return createSuccessResponse(
        {
          expenses: result.expenses,
          summary,
        },
        "Expenses retrieved successfully",
        result.pagination
      );
    } catch (error) {
      const denied = scopeFailure(error);
      if (denied) return createErrorResponse(denied.message, denied.status);
      console.error("[Expenses API] Error:", error);
      return createErrorResponse("Failed to fetch expenses", 500);
    }
  }
);

export const POST = withPermissionAndDB("financial_management")(
  async (user: any, request: NextRequest) => {
    try {
      const body = await request.json();

      if (!body?.category || !body?.description || !body?.amount || !body?.date) {
        return createErrorResponse(
          "Category, description, amount, and date are required"
        );
      }

      if ((body?.amount ?? 0) <= 0) {
        return createErrorResponse("Amount must be greater than 0");
      }
      if (!body.propertyId) {
        return createErrorResponse("Property is required");
      }
      await requirePropertyAccess(user, body.propertyId);

      const expense = await expenseService.createExpense({
        ...body,
        createdBy: user?.id,
      });

      return createSuccessResponse(expense, "Expense created successfully");
    } catch (error) {
      const denied = scopeFailure(error);
      if (denied) return createErrorResponse(denied.message, denied.status);
      console.error("[Expenses API] Create error:", error);
      return createErrorResponse("Failed to create expense", 500);
    }
  }
);
