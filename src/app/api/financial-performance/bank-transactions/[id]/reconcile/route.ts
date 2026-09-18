import { NextRequest } from "next/server";
import { z } from "zod";
import { BankTransaction, CashAccount } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { auditFinancialChange } from "@/lib/finance/audit";
import { AuditAction } from "@/models/AuditLog";

const schema = z.object({ status: z.enum(["matched", "excluded", "unmatched"]), matchedSourceType: z.string().trim().max(60).optional(), matchedSourceId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional() }).refine((value) => value.status !== "matched" || (value.matchedSourceType && value.matchedSourceId), { message: "A matched transaction needs a source record" });

export const PUT = withPermissionAndDB("financial_transaction_approve")(async (user: AuthenticatedAccessUser, request: NextRequest, context: { params: Promise<{ id: string }> }) => {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid reconciliation", 400);
    const { id } = await context.params;
    const scope = await resolvePropertyScope(user);
    const transaction = await BankTransaction.findOne({ _id: id, organizationKey: SINGLE_COMPANY_KEY });
    if (!transaction) return createErrorResponse("Bank transaction not found", 404);
    const account = await CashAccount.exists({ _id: transaction.cashAccountId, organizationKey: SINGLE_COMPANY_KEY, ...(user.isAdmin ? { $or: [{ propertyId: { $in: scope } }, { propertyId: { $exists: false } }] } : { propertyId: { $in: scope } }) });
    if (!account) return createErrorResponse("Bank transaction not found", 404);
    transaction.reconciliationStatus = parsed.data.status;
    transaction.matchedSourceType = parsed.data.matchedSourceType;
    transaction.matchedSourceId = parsed.data.matchedSourceId as never;
    await transaction.save();
    await auditFinancialChange(request, user, AuditAction.UPDATE, "bank_transaction", String(transaction._id), "Bank transaction reconciliation updated", parsed.data);
    return createSuccessResponse(transaction, "Reconciliation saved");
  } catch (error) { return handleApiError(error); }
});
