import { BankConnection, CashAccount } from "@/models";
import { createSuccessResponse, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { isPlaidConfigured } from "@/lib/finance/plaid";

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(async (user: AuthenticatedAccessUser) => {
  const propertyIds = await resolvePropertyScope(user);
  const accounts = await CashAccount.find({ organizationKey: SINGLE_COMPANY_KEY, propertyId: { $in: propertyIds }, active: true, bankConnectionId: { $exists: true } }).select("bankConnectionId").lean();
  const ids = [...new Set(accounts.map((account) => String(account.bankConnectionId)))];
  const connections = await BankConnection.find({ _id: { $in: ids }, organizationKey: SINGLE_COMPANY_KEY }).select("-accessTokenEncrypted").sort({ createdAt: -1 }).lean();
  return createSuccessResponse({ providerConfigured: isPlaidConfigured(), connections }, "Bank connections retrieved");
});
