import { NextRequest } from "next/server";
import { BankConnection, CashAccount } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { syncPlaidConnection } from "@/lib/finance/plaid";

export const POST = withPermissionAndDB("financial_transaction_create")(async (user: AuthenticatedAccessUser, _request: NextRequest, context: { params: Promise<{ id: string }> }) => {
  try {
    const { id } = await context.params;
    const scope = await resolvePropertyScope(user);
    const authorized = await CashAccount.exists({ organizationKey: SINGLE_COMPANY_KEY, bankConnectionId: id, propertyId: { $in: scope }, active: true });
    const outsideScope = user.isAdmin ? 0 : await CashAccount.countDocuments({ organizationKey: SINGLE_COMPANY_KEY, bankConnectionId: id, propertyId: { $nin: scope }, active: true });
    if (!authorized || outsideScope || !(await BankConnection.exists({ _id: id, organizationKey: SINGLE_COMPANY_KEY, status: { $ne: "disconnected" } }))) return createErrorResponse("Bank connection not found", 404);
    return createSuccessResponse(await syncPlaidConnection(id), "Bank transactions synchronized");
  } catch (error) { return handleApiError(error); }
});
