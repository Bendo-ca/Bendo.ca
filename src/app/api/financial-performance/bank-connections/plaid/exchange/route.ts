import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { BankConnection, CashAccount } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { requirePropertyAccess, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { connectPlaidItem, encryptPlaidToken, plaidRequest, syncPlaidConnection } from "@/lib/finance/plaid";
import { toMinorUnits } from "@/lib/finance/money";
import { auditFinancialChange } from "@/lib/finance/audit";
import { AuditAction } from "@/models/AuditLog";

const schema = z.object({ publicToken: z.string().min(10).max(1000), propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/), accountIds: z.array(z.string().min(1).max(200)).max(50).optional() });
export const POST = withPermissionAndDB("financial_settings_manage")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid bank connection", 400);
    const propertyId = await requirePropertyAccess(user, parsed.data.propertyId);
    const linked = await connectPlaidItem(parsed.data.publicToken);
    const allowed = parsed.data.accountIds ? new Set(parsed.data.accountIds) : null;
    const accounts = linked.accounts.filter((account) => account.type === "depository" && (!allowed || allowed.has(account.account_id)));
    if (!accounts.length) {
      await plaidRequest("/item/remove", { access_token: linked.access_token });
      return createErrorResponse("No supported deposit accounts were selected", 400);
    }
    const connection = await BankConnection.findOneAndUpdate(
      { organizationKey: SINGLE_COMPANY_KEY, provider: "plaid", externalConnectionId: linked.item_id },
      { $set: { accessTokenEncrypted: encryptPlaidToken(linked.access_token), institutionId: linked.institution.institution_id, institutionName: linked.institution.institution_name, status: "active", lastError: undefined }, $setOnInsert: { createdBy: user.id } },
      { upsert: true, new: true, runValidators: true },
    );
    for (const account of accounts) {
      const current = typeof account.balances.current === "number" ? Number(toMinorUnits(account.balances.current)) : undefined;
      await CashAccount.findOneAndUpdate(
        { organizationKey: SINGLE_COMPANY_KEY, bankConnectionId: connection._id, externalAccountId: account.account_id },
        { $set: { propertyId, name: account.official_name || account.name, institution: linked.institution.institution_name, accountLastFour: account.mask?.slice(-4), currency: account.balances.iso_currency_code || "CAD", active: true, providerCurrentBalanceMinor: current, providerBalanceDate: current === undefined ? undefined : new Date() }, $setOnInsert: { openingBalanceMinor: 0, openingBalanceDate: new Date(), createdBy: user.id } },
        { upsert: true, runValidators: true },
      );
    }
    const sync = await syncPlaidConnection(String(connection._id));
    await auditFinancialChange(request, user, AuditAction.CREATE, "bank_connection", String(connection._id), "Plaid bank connection created", { institutionName: connection.institutionName, propertyId: String(propertyId), accountCount: accounts.length });
    return createSuccessResponse({ connectionId: connection._id, accountCount: accounts.length, sync }, "Bank connected", 201);
  } catch (error) { return handleApiError(error); }
});
