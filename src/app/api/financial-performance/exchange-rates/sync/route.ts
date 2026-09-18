import { NextRequest } from "next/server";
import { z } from "zod";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { syncBankOfCanadaRates } from "@/lib/finance/bank-of-canada";

const schema = z.object({ currencies: z.array(z.string().length(3)).min(1).max(20), startDate: z.string().date(), endDate: z.string().date() });
export const POST = withPermissionAndDB("financial_settings_manage")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid sync range", 400);
    const result = await syncBankOfCanadaRates(SINGLE_COMPANY_KEY, parsed.data.currencies, parsed.data.startDate, parsed.data.endDate, user.id);
    return createSuccessResponse(result, "Bank of Canada exchange rates synchronized");
  } catch (error) { return handleApiError(error); }
});
