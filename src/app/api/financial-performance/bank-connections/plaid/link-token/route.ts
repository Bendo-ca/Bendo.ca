import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { createPlaidLinkToken } from "@/lib/finance/plaid";

export const POST = withPermissionAndDB("financial_settings_manage")(async (user: AuthenticatedAccessUser) => {
  try { return createSuccessResponse(await createPlaidLinkToken(user.id), "Plaid Link token created"); }
  catch (error) { if (error instanceof Error && error.message === "Plaid is not configured") return createErrorResponse(error.message, 503); return handleApiError(error); }
});
