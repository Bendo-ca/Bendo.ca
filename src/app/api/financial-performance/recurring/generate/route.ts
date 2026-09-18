import { NextRequest } from "next/server";
import { z } from "zod";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { generateRecurringEntries } from "@/lib/finance/recurring";

const schema = z.object({ throughDate: z.coerce.date().default(() => new Date()) });
export const POST = withPermissionAndDB("financial_transaction_approve")(async (_user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    const parsed = schema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return createErrorResponse("Invalid generation date", 400);
    return createSuccessResponse(await generateRecurringEntries(SINGLE_COMPANY_KEY, parsed.data.throughDate), "Recurring entries generated");
  } catch (error) { return handleApiError(error); }
});
