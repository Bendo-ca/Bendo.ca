import { randomUUID } from "crypto";
import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { BankTransaction, CashAccount } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { toMinorUnits } from "@/lib/finance/money";
import { auditFinancialChange } from "@/lib/finance/audit";
import { AuditAction } from "@/models/AuditLog";

const schema = z.object({ cashAccountId: z.string().regex(/^[0-9a-fA-F]{24}$/), transactionDate: z.coerce.date(), description: z.string().trim().min(1).max(500), amount: z.coerce.number().refine((value) => value !== 0, "Amount cannot be zero"), currency: z.string().length(3).default("CAD") });
async function authorizedAccount(user: AuthenticatedAccessUser, id: string) {
  const scope = await resolvePropertyScope(user);
  return CashAccount.findOne({ _id: id, organizationKey: SINGLE_COMPANY_KEY, active: true, ...(user.isAdmin ? { $or: [{ propertyId: { $in: scope } }, { propertyId: { $exists: false } }] } : { propertyId: { $in: scope } }) });
}

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const account = request.nextUrl.searchParams.get("cashAccountId");
  if (!account || !(await authorizedAccount(user, account))) return createErrorResponse("Cash account not found", 404);
  const records = await BankTransaction.find({ organizationKey: SINGLE_COMPANY_KEY, cashAccountId: account, status: { $ne: "removed" } }).sort({ transactionDate: -1, _id: -1 }).limit(250).lean();
  return createSuccessResponse(records, "Bank transactions retrieved");
});

export const POST = withPermissionAndDB("financial_transaction_create")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid transaction", 400);
    const account = await authorizedAccount(user, parsed.data.cashAccountId);
    if (!account) return createErrorResponse("Cash account not found", 404);
    const transaction = await BankTransaction.create({ organizationKey: SINGLE_COMPANY_KEY, cashAccountId: account._id, propertyId: account.propertyId, providerTransactionId: `manual:${randomUUID()}`, transactionDate: parsed.data.transactionDate, postedDate: parsed.data.transactionDate, description: parsed.data.description, amountMinor: Number(toMinorUnits(parsed.data.amount)), currency: parsed.data.currency.toUpperCase(), status: "posted", reconciliationStatus: "unmatched", importedAt: new Date(), source: "manual", createdBy: user.id });
    await auditFinancialChange(request, user, AuditAction.CREATE, "bank_transaction", String(transaction._id), "Manual bank transaction created", transaction.toObject());
    return createSuccessResponse(transaction, "Manual bank transaction created", 201);
  } catch (error) { return handleApiError(error); }
});
