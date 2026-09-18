import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { BankTransaction, CashAccount } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { toMinorUnits } from "@/lib/finance/money";
import { auditFinancialChange } from "@/lib/finance/audit";
import { AuditAction } from "@/models/AuditLog";

const item = z.object({ providerTransactionId: z.string().trim().min(1).max(160), transactionDate: z.coerce.date(), postedDate: z.coerce.date().optional(), description: z.string().trim().min(1).max(500), amount: z.coerce.number(), currency: z.string().length(3), status: z.enum(["pending", "posted", "removed"]).default("posted") });
const schema = z.object({ cashAccountId: z.string().regex(/^[0-9a-fA-F]{24}$/), source: z.enum(["bank_feed", "csv", "manual"]), transactions: z.array(item).min(1).max(1000) });

export const POST = withPermissionAndDB("financial_transaction_create")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid bank import", 400);
    const scope = await resolvePropertyScope(user);
    const account = await CashAccount.findOne({ _id: parsed.data.cashAccountId, organizationKey: SINGLE_COMPANY_KEY, ...(user.isAdmin ? { $or: [{ propertyId: { $in: scope } }, { propertyId: { $exists: false } }] } : { propertyId: { $in: scope } }) }).lean();
    if (!account) return createErrorResponse("Cash account not found", 404);
    const operations = parsed.data.transactions.map((transaction) => ({ updateOne: { filter: { organizationKey: SINGLE_COMPANY_KEY, cashAccountId: account._id, providerTransactionId: transaction.providerTransactionId }, update: { $set: { propertyId: account.propertyId, transactionDate: transaction.transactionDate, postedDate: transaction.postedDate, description: transaction.description, amountMinor: Number(toMinorUnits(transaction.amount)), currency: transaction.currency.toUpperCase(), status: transaction.status, source: parsed.data.source, importedAt: new Date() }, $setOnInsert: { reconciliationStatus: "unmatched" as const, createdBy: Types.ObjectId.isValid(user.id) ? new Types.ObjectId(user.id) : undefined } }, upsert: true } }));
    const result = await BankTransaction.bulkWrite(operations, { ordered: false });
    await auditFinancialChange(request, user, AuditAction.BULK_IMPORT, "bank_transaction_import", String(account._id), "Bank transactions imported", { imported: result.upsertedCount, updated: result.modifiedCount, source: parsed.data.source });
    return createSuccessResponse({ imported: result.upsertedCount, updated: result.modifiedCount }, "Bank transactions imported");
  } catch (error) { return handleApiError(error); }
});
