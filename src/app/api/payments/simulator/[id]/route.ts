/**
 * Backs the payment simulator page. Returns 404 unless
 * PAYMENT_PROVIDER=simulated.
 */
export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import {
  AuthenticatedAccessUser,
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  withAccessAndDB,
} from "@/lib/api-utils";
import { Payment } from "@/models";
import { fromMinorUnits } from "@/lib/payments/amounts";
import { isPaymentSimulationEnabled } from "@/lib/payments/simulation-mode";
import {
  getSimulatedPayment,
  resolveSimulatedPayment,
} from "@/lib/payments/simulated-stripe";
import { handleWebhookEvent } from "@/lib/stripe";
import { isOwnedTenantId, resolveTenantIdentityContext } from "@/lib/tenant-utils";

type Context = { params: Promise<{ id: string }> };

/** The simulated object, only if this user may act on the payment behind it. */
async function loadForUser(user: AuthenticatedAccessUser, id: string) {
  if (!isPaymentSimulationEnabled()) return null;
  const object = await getSimulatedPayment(id);
  if (!object) return null;
  const payment = await Payment.findOne(
    object.object === "checkout.session"
      ? { stripeCheckoutSessionId: id }
      : { stripePaymentIntentId: id },
  );
  if (!payment) return null;
  if (user.isTenant) {
    const identity = await resolveTenantIdentityContext(user.id);
    if (!isOwnedTenantId(String(payment.tenantId), identity?.tenantIdentityIds, user.id)) {
      return null;
    }
  }
  return object;
}

function describe(object: any) {
  const returnUrl = (template?: string) =>
    template ? template.replace("{CHECKOUT_SESSION_ID}", object.id) : null;
  return {
    id: object.id,
    amount: fromMinorUnits(object.amount_total ?? object.amount, object.currency),
    currency: String(object.currency).toUpperCase(),
    status: object.status,
    successUrl: returnUrl(object.success_url),
    cancelUrl: returnUrl(object.cancel_url),
  };
}

export const GET = withAccessAndDB({})(
  async (user: AuthenticatedAccessUser, _request: NextRequest, context: Context) => {
    try {
      const object = await loadForUser(user, (await context.params).id);
      if (!object) return createErrorResponse("Simulated payment not found", 404);
      return createSuccessResponse(describe(object));
    } catch (error) {
      return handleApiError(error);
    }
  },
);

export const POST = withAccessAndDB({})(
  async (user: AuthenticatedAccessUser, request: NextRequest, context: Context) => {
    try {
      const { id } = await context.params;
      const { outcome } = await request.json().catch(() => ({}));
      if (!["success", "declined", "cancel"].includes(outcome)) {
        return createErrorResponse("outcome must be success, declined or cancel", 400);
      }
      if (!(await loadForUser(user, id))) {
        return createErrorResponse("Simulated payment not found", 404);
      }
      const { object, event } = await resolveSimulatedPayment(id, outcome);
      // Settle through the same code a real Stripe webhook would reach.
      if (event) await handleWebhookEvent(event as any);
      return createSuccessResponse(describe(object));
    } catch (error) {
      return handleApiError(error);
    }
  },
);
