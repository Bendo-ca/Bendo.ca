/**
 * Bendo - Single Expense API Routes
 * GET/PUT/DELETE /api/accounting/expenses/[id]
 */

import { NextRequest } from "next/server";
import {
  withPermissionAndDB,
  createSuccessResponse,
  createErrorResponse,
  isValidObjectId,
} from "@/lib/api-utils";
import { expenseService } from "@/lib/services/expense.service";
import { requirePropertyAccess } from "@/lib/finance/access";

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
  async (
    user: any,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid expense ID", 400);
      }

      const expense = await expenseService.getExpense(id);
      if (!expense) {
        return createErrorResponse("Expense not found", 404);
      }
      if (!expense.propertyId) {
        if (!user.isAdmin) return createErrorResponse("Expense access denied", 403);
      } else {
        await requirePropertyAccess(user, String((expense.propertyId as any)._id || expense.propertyId));
      }

      return createSuccessResponse(expense, "Expense retrieved successfully");
    } catch (error) {
      const denied = scopeFailure(error);
      if (denied) return createErrorResponse(denied.message, denied.status);
      console.error("[Expense API] GET error:", error);
      return createErrorResponse("Failed to fetch expense", 500);
    }
  }
);

export const PUT = withPermissionAndDB("financial_management")(
  async (
    user: any,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid expense ID", 400);
      }

      const body = await request.json();
      const existing = await expenseService.getExpense(id);
      if (!existing) return createErrorResponse("Expense not found", 404);
      if (existing.accountingStatus === "posted") {
        return createErrorResponse("Posted expenses must be corrected with a reversal", 409);
      }
      if (!existing.propertyId) {
        if (!user.isAdmin) return createErrorResponse("Expense access denied", 403);
      } else {
        await requirePropertyAccess(user, String((existing.propertyId as any)._id || existing.propertyId));
      }
      if (body.propertyId) await requirePropertyAccess(user, body.propertyId);
      const expense = await expenseService.updateExpense(id, body);

      if (!expense) {
        return createErrorResponse("Expense not found", 404);
      }

      return createSuccessResponse(expense, "Expense updated successfully");
    } catch (error) {
      const denied = scopeFailure(error);
      if (denied) return createErrorResponse(denied.message, denied.status);
      console.error("[Expense API] PUT error:", error);
      return createErrorResponse("Failed to update expense", 500);
    }
  }
);

export const DELETE = withPermissionAndDB("financial_management")(
  async (
    user: any,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid expense ID", 400);
      }

      const existing = await expenseService.getExpense(id);
      if (!existing) return createErrorResponse("Expense not found", 404);
      if (existing.accountingStatus === "posted") {
        return createErrorResponse("Posted expenses must be voided or reversed", 409);
      }
      if (!existing.propertyId) {
        if (!user.isAdmin) return createErrorResponse("Expense access denied", 403);
      } else {
        await requirePropertyAccess(user, String((existing.propertyId as any)._id || existing.propertyId));
      }
      await expenseService.deleteExpense(id);

      return createSuccessResponse(null, "Expense deleted successfully");
    } catch (error) {
      const denied = scopeFailure(error);
      if (denied) return createErrorResponse(denied.message, denied.status);
      console.error("[Expense API] DELETE error:", error);
      return createErrorResponse("Failed to delete expense", 500);
    }
  }
);
