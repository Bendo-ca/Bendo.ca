/**
 * Bendo - Sandbox payment provider
 *
 * A complete, fake provider used to exercise the whole provider path (start,
 * confirm, signed notification, settlement) without any network or money. It
 * exists only while PAYMENT_PROVIDER=simulated, the same opt-in switch as the
 * built-in Stripe simulator. It is also the template to copy for a real
 * provider: see docs/payment-providers.md.
 */
import crypto from "crypto";
import { PaymentMethod } from "@/types";
import { isPaymentSimulationEnabled } from "@/lib/payments/simulation-mode";
import {
  ProviderError,
  type PaymentProvider,
  type ProviderOutcome,
  type ProviderWebhookEvent,
} from "./types";

/** Secret that signs sandbox notifications. Null when nothing is configured: fail closed. */
export function sandboxWebhookSecret(
  env: Record<string, string | undefined> = process.env
): string | null {
  const explicit = env.PAYMENT_SANDBOX_WEBHOOK_SECRET;
  if (explicit) return explicit;
  const base = env.BETTER_AUTH_SECRET || env.AUTH_SECRET || env.NEXTAUTH_SECRET;
  if (!base) return null;
  return crypto.createHmac("sha256", base).update("sandbox-webhook").digest("hex");
}

export function signSandboxPayload(rawBody: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifySandboxSignature(
  rawBody: string,
  signature: string | null,
  secret: string | null
): boolean {
  if (!secret || !signature) return false;
  const expected = Buffer.from(signSandboxPayload(rawBody, secret), "hex");
  let received: Buffer;
  try {
    received = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

export const sandboxProvider: PaymentProvider = {
  id: "sandbox",
  label: "Sandbox (test only)",
  paymentMethod: PaymentMethod.BANK_TRANSFER,

  isAvailable: () => isPaymentSimulationEnabled(),

  async begin() {
    return {
      reference: `sbx_${crypto.randomBytes(10).toString("hex")}`,
      clientPayload: {
        instructions: "Confirm with outcome: success or failed. Test provider, no money moves.",
      },
    };
  },

  async confirm({ reference, expectedAmount, payload }): Promise<ProviderOutcome> {
    const outcome = String(payload?.outcome ?? "");
    if (outcome === "success") {
      return { status: "succeeded", reference, amount: expectedAmount, paidAt: new Date() };
    }
    if (outcome === "failed") {
      return { status: "failed", reference, failureReason: "Declined by the sandbox provider" };
    }
    return { status: "pending", reference };
  },

  async parseWebhook({ rawBody, headers }): Promise<ProviderWebhookEvent | null> {
    const secret = sandboxWebhookSecret();
    if (!verifySandboxSignature(rawBody, headers.get("x-sandbox-signature"), secret)) {
      throw new ProviderError("Invalid webhook signature", 400);
    }
    let event: { id?: unknown; reference?: unknown; status?: unknown; amount?: unknown };
    try {
      event = JSON.parse(rawBody);
    } catch {
      throw new ProviderError("Webhook body is not valid JSON", 400);
    }
    if (typeof event.reference !== "string" || typeof event.id !== "string") return null;
    const status =
      event.status === "succeeded" || event.status === "failed" ? event.status : "pending";
    return {
      eventId: event.id,
      outcome: {
        status,
        reference: event.reference,
        amount: typeof event.amount === "number" ? event.amount : undefined,
        paidAt: new Date(),
        failureReason: status === "failed" ? "Reported as failed by the sandbox provider" : undefined,
      },
    };
  },
};
