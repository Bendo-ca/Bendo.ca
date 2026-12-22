/**
 * Bendo - Pay an invoice through any registered payment provider
 * POST /api/invoices/[id]/pay   { provider: "<id>", amount: number }
 *
 * Starts the payment: takes the invoice's single live checkout slot, asks the
 * provider to begin, and returns what the browser needs to continue. The
 * payer's confirmation (or the provider's notification) settles it.
 */
import { NextRequest } from "next/server";
import { ensurePaymentIndexes, User } from "@/models";
import { PaymentMethod, PaymentStatus, PaymentType } from "@/types";
import { createSuccessResponse, createErrorResponse, handleApiError } from "@/lib/api-utils";
import { getPaymentCurrency } from "@/lib/services/payment-config.service";
import { toMinorUnits } from "@/lib/payments/amounts";
import {
  acquireInvoiceGatewayAttempt,
  canReuseInvoiceGatewayAttempt,
  failInvoiceGatewayAttempt,
} from "@/lib/payments/gateway-attempts";
import { authorizeInvoicePayment } from "@/lib/payments/providers/invoice-access";
import { getPaymentProvider } from "@/lib/payments/providers/registry";
import { providerReferenceKey } from "@/lib/payments/providers/settlement";

export const dynamic = "force-dynamic";

function resolveOrigin(request: NextRequest): string {
  const configured = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.trim().replace(/\/+$/, "");
  return request.nextUrl.origin || "http://localhost:3000";
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authorized = await authorizeInvoicePayment(request, id);
    if ("response" in authorized) return authorized.response;
    const { userId, accessProfile, invoice, tenantRef } = authorized.ok;
    await ensurePaymentIndexes();

    const body = await request.json().catch(() => ({}));
    const provider = getPaymentProvider(body?.provider);
    if (!provider) {
      return createErrorResponse("This payment provider is not available", 400);
    }

    if (invoice.status === "paid") return createErrorResponse("Invoice is already paid", 400);
    if (invoice.status === "cancelled") return createErrorResponse("Cannot pay cancelled invoice", 400);
    if (invoice.balanceRemaining <= 0) {
      return createErrorResponse("Invoice has no remaining balance", 400);
    }

    const amount = Number(body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return createErrorResponse("Invalid payment amount", 400);
    }
    if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
      return createErrorResponse("Payment amount cannot have more than two decimals", 400);
    }
    if (amount > invoice.balanceRemaining) {
      return createErrorResponse("Payment amount exceeds remaining balance", 400);
    }

    const payer = await User.findById(
      accessProfile.isTenant ? userId : tenantRef._id.toString()
    );
    if (!payer) return createErrorResponse("Tenant not found", 404);

    const currency = await getPaymentCurrency();
    const attempt = await acquireInvoiceGatewayAttempt({
      invoiceId: invoice._id.toString(),
      balanceRemaining: invoice.balanceRemaining,
      provider: provider.id,
      flow: "checkout",
      paymentData: {
        tenantId: tenantRef._id,
        propertyId: (invoice.propertyId as unknown as { _id: unknown })._id,
        leaseId: invoice.leaseId,
        invoiceId: invoice._id,
        amount,
        paymentMethod: provider.paymentMethod ?? PaymentMethod.OTHER,
        status: PaymentStatus.PENDING,
        type: PaymentType.INVOICE,
        dueDate: invoice.dueDate,
        description: `Online payment for invoice ${invoice.invoiceNumber} (${provider.label})`,
        createdBy: userId,
      },
    });
    const payment = attempt.payment;

    if (!attempt.created) {
      if (
        !canReuseInvoiceGatewayAttempt(payment, provider.id, amount, "checkout") ||
        !payment.providerReference
      ) {
        return createErrorResponse(
          "Another checkout is already active for this invoice balance. Complete it or wait for it to finish before starting a new one.",
          409
        );
      }
      return createSuccessResponse(
        {
          provider: provider.id,
          reference: payment.providerReference.slice(provider.id.length + 1),
          url: payment.gatewayAttempt?.checkoutUrl ?? null,
          payment: { id: payment._id, amount: payment.amount, status: payment.status },
          reused: true,
        },
        "Existing payment reused"
      );
    }

    const origin = resolveOrigin(request);
    const returnPath = `/dashboard/accounting/invoices/${invoice._id.toString()}`;
    let begun;
    try {
      begun = await provider.begin({
        paymentId: payment._id.toString(),
        invoiceId: invoice._id.toString(),
        invoiceNumber: invoice.invoiceNumber,
        amount,
        currency,
        payer: {
          id: payer._id.toString(),
          email: payer.email,
          name: `${payer.firstName} ${payer.lastName}`.trim(),
        },
        returnUrl: `${origin}${returnPath}?payment=success&provider=${provider.id}`,
        cancelUrl: `${origin}${returnPath}?payment=canceled`,
      });
    } catch (error) {
      await failInvoiceGatewayAttempt(
        payment._id.toString(),
        `${provider.label} could not start the payment`
      );
      throw error;
    }

    payment.providerReference = providerReferenceKey(provider.id, begun.reference);
    payment.gatewayAttempt = {
      ...payment.gatewayAttempt!,
      checkoutUrl: begun.redirectUrl,
      currency: currency.toLowerCase(),
      amountMinor: toMinorUnits(amount, currency),
    };
    await payment.save();

    return createSuccessResponse(
      {
        provider: provider.id,
        reference: begun.reference,
        url: begun.redirectUrl ?? null,
        clientPayload: begun.clientPayload ?? null,
        payment: { id: payment._id, amount: payment.amount, status: payment.status },
      },
      "Payment started"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
