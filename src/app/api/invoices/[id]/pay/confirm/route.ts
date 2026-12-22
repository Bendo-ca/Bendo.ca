/**
 * Bendo - Confirm a provider payment
 * POST /api/invoices/[id]/pay/confirm   { provider, reference, payload? }
 *
 * Called when the payer comes back. Asks the provider what happened and, when
 * the money was collected, settles the payment. Safe to call repeatedly.
 */
import { NextRequest } from "next/server";
import { Invoice } from "@/models";
import { PaymentStatus } from "@/types";
import { createSuccessResponse, createErrorResponse, handleApiError } from "@/lib/api-utils";
import { authorizeInvoicePayment } from "@/lib/payments/providers/invoice-access";
import { getPaymentProvider } from "@/lib/payments/providers/registry";
import {
  applyProviderOutcome,
  findPaymentByProviderReference,
} from "@/lib/payments/providers/settlement";
import { ProviderError } from "@/lib/payments/providers/types";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authorized = await authorizeInvoicePayment(request, id);
    if ("response" in authorized) return authorized.response;
    const { invoice } = authorized.ok;

    const body = await request.json().catch(() => ({}));
    const provider = getPaymentProvider(body?.provider);
    if (!provider) return createErrorResponse("This payment provider is not available", 400);
    const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
    if (!reference) return createErrorResponse("A payment reference is required", 400);

    const payment = await findPaymentByProviderReference(provider, reference, id);
    if (!payment) return createErrorResponse("Payment not found", 404);

    const view = async (applied: boolean) => {
      const fresh = await Invoice.findById(id).select("status balanceRemaining amountPaid");
      const current = await findPaymentByProviderReference(provider, reference, id);
      return createSuccessResponse(
        {
          status: current?.status ?? payment.status,
          applied,
          invoice: fresh
            ? { status: fresh.status, balanceRemaining: fresh.balanceRemaining }
            : null,
        },
        "Payment status retrieved"
      );
    };

    // Already settled (for example the notification came first): report it.
    if (payment.status === PaymentStatus.PAID) {
      // Heal a payment that was claimed but never reached its invoice.
      await applyProviderOutcome(provider, payment, {
        status: "succeeded",
        reference,
        amount: payment.amountPaid ?? payment.amount,
      });
      return view(false);
    }

    const outcome = await provider.confirm({
      reference,
      expectedAmount: payment.amount,
      payload:
        body?.payload && typeof body.payload === "object"
          ? (body.payload as Record<string, unknown>)
          : {},
    });
    const result = await applyProviderOutcome(provider, payment, outcome);
    return view(result.applied);
  } catch (error) {
    if (error instanceof ProviderError) {
      return createErrorResponse(error.message, error.statusCode);
    }
    return handleApiError(error);
  }
}
