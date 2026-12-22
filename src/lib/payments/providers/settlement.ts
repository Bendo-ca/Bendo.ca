/**
 * Bendo - Provider payment settlement
 *
 * The one place where a payment collected by a provider becomes accounting
 * fact: the Payment is claimed (PENDING -> PAID, once), then applied to its
 * invoice. Idempotent, so a browser confirmation and a notification arriving
 * together settle it exactly once.
 */
import connectDB from "@/lib/mongodb";
import { Payment } from "@/models";
import { PaymentStatus } from "@/types";
import { financeDAL } from "@/lib/dal";
import { failInvoiceGatewayAttempt } from "@/lib/payments/gateway-attempts";
import { ProviderError, type PaymentProvider, type ProviderOutcome } from "./types";

const MONEY_EPSILON = 0.005;

/** Value stored on Payment.providerReference: unique across providers. */
export function providerReferenceKey(providerId: string, reference: string): string {
  return `${providerId}:${reference}`;
}

export function amountsMatch(expected: number, received: number | undefined): boolean {
  return (
    typeof received === "number" &&
    Number.isFinite(received) &&
    Math.abs(expected - received) < MONEY_EPSILON
  );
}

export async function findPaymentByProviderReference(
  provider: Pick<PaymentProvider, "id">,
  reference: string,
  invoiceId?: string
) {
  await connectDB();
  return Payment.findOne({
    providerReference: providerReferenceKey(provider.id, reference),
    deletedAt: null,
    ...(invoiceId ? { invoiceId } : {}),
  });
}

export interface SettlementResult {
  /** True when this call is the one that marked the payment paid. */
  applied: boolean;
  payment: Awaited<ReturnType<typeof findPaymentByProviderReference>>;
}

/** Apply a provider's outcome to the Payment it belongs to. */
export async function applyProviderOutcome(
  provider: PaymentProvider,
  payment: NonNullable<SettlementResult["payment"]>,
  outcome: ProviderOutcome
): Promise<SettlementResult> {
  if (outcome.status === "pending") return { applied: false, payment };

  if (outcome.status === "failed") {
    if (payment.status === PaymentStatus.PENDING || payment.status === PaymentStatus.OVERDUE) {
      await failInvoiceGatewayAttempt(
        String(payment._id),
        outcome.failureReason || `${provider.label} reported a failure`
      );
    }
    return { applied: false, payment: await Payment.findById(payment._id) };
  }

  // Never settle a different amount than the one we asked for.
  if (!amountsMatch(payment.amount, outcome.amount)) {
    throw new ProviderError(
      `${provider.label} reported ${outcome.amount} for a payment of ${payment.amount}; reconcile it manually`,
      409
    );
  }

  const now = outcome.paidAt ?? new Date();
  // REFUNDED/CANCELLED are terminal: a replayed event must not resurrect them.
  const claimed = await Payment.findOneAndUpdate(
    {
      _id: payment._id,
      status: {
        $nin: [PaymentStatus.PAID, PaymentStatus.REFUNDED, PaymentStatus.CANCELLED],
      },
    },
    {
      $set: {
        status: PaymentStatus.PAID,
        paidDate: now,
        amountPaid: outcome.amount,
        paymentMethod: provider.paymentMethod,
      },
      $push: {
        paymentHistory: {
          amount: outcome.amount,
          paymentMethod: provider.paymentMethod,
          paidDate: now,
          transactionId: outcome.reference,
          notes: `Payment collected via ${provider.label}`,
        },
      },
    },
    { new: true }
  );

  const settled = claimed ?? (await Payment.findById(payment._id));
  // Allocation is idempotent: running it again also heals a payment that was
  // claimed but crashed before reaching the invoice.
  if (settled?.status === PaymentStatus.PAID && settled.invoiceId) {
    await financeDAL.allocatePayment({
      paymentId: String(settled._id),
      invoiceId: String(settled.invoiceId),
      paymentAmount: Number(settled.amountPaid ?? outcome.amount),
    });
  }
  return { applied: Boolean(claimed), payment: settled };
}
