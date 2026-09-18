import { NextRequest } from "next/server";
import { BankConnection, CashAccount } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { plaidRequest } from "@/lib/finance/plaid";
import { decryptSensitiveValue } from "@/lib/sensitive-data";
import { auditFinancialChange } from "@/lib/finance/audit";
import { AuditAction } from "@/models/AuditLog";

export const DELETE = withPermissionAndDB("financial_settings_manage")(async (user: AuthenticatedAccessUser, request: NextRequest, context: { params: Promise<{ id: string }> }) => {
  try {
    const { id } = await context.params;
    const scope = await resolvePropertyScope(user);
    if (!(await CashAccount.exists({ organizationKey: SINGLE_COMPANY_KEY, bankConnectionId: id, propertyId: { $in: scope } }))) return createErrorResponse("Bank connection not found", 404);
    if (!user.isAdmin && await CashAccount.exists({ organizationKey: SINGLE_COMPANY_KEY, bankConnectionId: id, propertyId: { $nin: scope } })) return createErrorResponse("Bank connection not found", 404);
    const connection = await BankConnection.findOne({ _id: id, organizationKey: SINGLE_COMPANY_KEY }).select("+accessTokenEncrypted");
    if (!connection) return createErrorResponse("Bank connection not found", 404);
    const token = decryptSensitiveValue(connection.accessTokenEncrypted);
    if (token && connection.status !== "disconnected") await plaidRequest("/item/remove", { access_token: token });
    connection.status = "disconnected";
    connection.accessTokenEncrypted = "revoked";
    await connection.save();
    await CashAccount.updateMany({ organizationKey: SINGLE_COMPANY_KEY, bankConnectionId: connection._id }, { $set: { active: false } });
    await auditFinancialChange(request, user, AuditAction.DELETE, "bank_connection", id, "Bank connection disconnected");
    return createSuccessResponse({ id }, "Bank disconnected");
  } catch (error) { return handleApiError(error); }
});
