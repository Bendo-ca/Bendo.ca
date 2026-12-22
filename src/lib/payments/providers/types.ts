/**
 * Bendo - Payment provider contract
 *
 * One interface for any way of collecting money against an invoice (a card
 * processor, a bank-debit service, an e-transfer partner...). A provider only
 * knows how to START a payment, CONFIRM what happened and, optionally, read a
 * signed notification. Everything that follows (marking the payment paid,
 * applying it to the invoice, receipts, refunds) is shared and lives in
 * `settlement.ts`, so a new provider never touches accounting code.
 *
 * Amounts are in major units (dollars), exactly as stored on the Payment.
 */
import type { PaymentMethod } from "@/types";

/** Ids stored on Payment.gatewayAttempt.provider. Add yours here and in models/Payment.ts. */
export type ProviderId = "sandbox";

export interface ProviderBeginInput {
  paymentId: string;
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
  currency: string;
  payer: { id: string; email: string; name: string };
  /** Where the provider sends the payer after success or cancel. */
  returnUrl: string;
  cancelUrl: string;
}

export interface ProviderBeginResult {
  /** The provider's own identifier for this attempt. Stored, unique per provider. */
  reference: string;
  /** Hosted page to send the payer to, when the provider has one. */
  redirectUrl?: string;
  /** Anything the browser needs to continue (tokens, instructions). Never secrets. */
  clientPayload?: Record<string, unknown>;
}

export type ProviderOutcomeStatus = "succeeded" | "failed" | "pending";

export interface ProviderOutcome {
  status: ProviderOutcomeStatus;
  reference: string;
  /** Amount the provider says it collected, in major units. */
  amount?: number;
  paidAt?: Date;
  failureReason?: string;
}

export interface ProviderConfirmInput {
  reference: string;
  /** What the Payment says should have been collected. */
  expectedAmount: number;
  /** Whatever the browser sends back after the payer returns. */
  payload: Record<string, unknown>;
}

export interface ProviderWebhookInput {
  rawBody: string;
  headers: Headers;
}

export interface ProviderWebhookEvent {
  /** Unique per delivery attempt's event, used to ignore replays. */
  eventId: string;
  outcome: ProviderOutcome;
}

export interface PaymentProvider {
  id: ProviderId;
  label: string;
  /** How the resulting Payment is labelled in statements and reports. */
  paymentMethod: PaymentMethod;
  /** False hides the provider everywhere (missing credentials, wrong environment). */
  isAvailable(): boolean;
  begin(input: ProviderBeginInput): Promise<ProviderBeginResult>;
  /** Ask the provider (or check the browser's proof) what became of an attempt. */
  confirm(input: ProviderConfirmInput): Promise<ProviderOutcome>;
  /**
   * Verify the signature of a notification and describe it. Throw an error with
   * `statusCode: 400` when the signature is wrong; return null to ignore an
   * event that is not about a payment.
   */
  parseWebhook?(input: ProviderWebhookInput): Promise<ProviderWebhookEvent | null>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
