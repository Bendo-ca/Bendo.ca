/**
 * Bendo - Payment providers available to the signed-in user
 * GET /api/payments/providers  ->  [{ id, label }]
 */
import { auth } from "@/lib/auth";
import { createSuccessResponse, createErrorResponse } from "@/lib/api-utils";
import { listAvailablePaymentProviders } from "@/lib/payments/providers/registry";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user) return createErrorResponse("Authentication required", 401);
  return createSuccessResponse(
    listAvailablePaymentProviders().map(({ id, label }) => ({ id, label })),
    "Payment providers retrieved"
  );
}
