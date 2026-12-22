/**
 * Bendo - Payment provider notifications
 * POST /api/payments/webhook/[provider]
 *
 * Public by nature: the provider authenticates itself by signature, checked in
 * `provider.parseWebhook`. Each event is processed once (the inbox ignores
 * replays) and released again if processing fails so the provider's retry runs.
 */
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import { getPaymentProvider } from "@/lib/payments/providers/registry";
import {
  applyProviderOutcome,
  findPaymentByProviderReference,
} from "@/lib/payments/providers/settlement";
import { ProviderError } from "@/lib/payments/providers/types";
import {
  claimWebhookEvent,
  ensureWebhookInboxIndexes,
  releaseWebhookEvent,
} from "@/lib/webhook-inbox";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider: providerId } = await params;
  const provider = getPaymentProvider(providerId);
  if (!provider?.parseWebhook) {
    return NextResponse.json({ error: "Unknown payment provider" }, { status: 404 });
  }

  try {
    await connectDB();
    const collection = `${provider.id}_webhook_events`;
    await ensureWebhookInboxIndexes(collection);

    const rawBody = await request.text();
    const event = await provider.parseWebhook({ rawBody, headers: request.headers });
    if (!event) return NextResponse.json({ received: true, ignored: true });

    if (!(await claimWebhookEvent(collection, event.eventId, event.outcome.status))) {
      return NextResponse.json({ received: true, duplicate: true });
    }
    try {
      const payment = await findPaymentByProviderReference(provider, event.outcome.reference);
      if (!payment) {
        // Not ours (or not yet written): the provider will retry.
        await releaseWebhookEvent(collection, event.eventId);
        return NextResponse.json({ error: "Payment not found" }, { status: 404 });
      }
      await applyProviderOutcome(provider, payment, event.outcome);
    } catch (processingError) {
      await releaseWebhookEvent(collection, event.eventId);
      throw processingError;
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    if (error instanceof ProviderError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error(`Payment webhook (${providerId}) error:`, error);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}
