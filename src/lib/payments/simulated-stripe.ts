/**
 * A stand-in for the parts of the Stripe SDK this application calls, used when
 * PAYMENT_PROVIDER=simulated. No network access and no real money: objects are
 * kept in MongoDB and a payment succeeds when someone clicks on the simulator
 * page. Everything downstream (invoices, allocation, refunds) is the real code.
 *
 * To go live, remove PAYMENT_PROVIDER and configure real Stripe keys.
 */
import crypto from "crypto";
import mongoose from "mongoose";
import type Stripe from "stripe";

import connectDB from "@/lib/mongodb";
import { isPaymentSimulationEnabled } from "@/lib/payments/simulation-mode";

export const SIMULATOR_COLLECTION = "simulated_gateway_objects";

type Obj = Record<string, any>;

async function collection() {
  await connectDB();
  return mongoose.connection.db!.collection<Obj & { _id: any }>(SIMULATOR_COLLECTION);
}

const newId = (prefix: string) =>
  `${prefix}_sim_${crypto.randomBytes(12).toString("hex")}`;
const now = () => Math.floor(Date.now() / 1000);

function strip(doc: Obj | null): any {
  if (!doc) return null;
  const { _id, idempotencyKey, ...rest } = doc;
  return rest;
}

async function get(id: string, object: string): Promise<any> {
  const found = await (await collection()).findOne({ _id: id as any, object });
  if (!found) throw new Error(`No such simulated ${object}: ${id}`);
  return strip(found);
}

async function insert(value: Obj, idempotencyKey?: string): Promise<any> {
  await (await collection()).insertOne({
    ...value,
    _id: value.id,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
  return value;
}

async function update(id: string, changes: Obj): Promise<any> {
  await (await collection()).updateOne({ _id: id as any }, { $set: changes });
  return strip(await (await collection()).findOne({ _id: id as any }));
}

async function replay(idempotencyKey?: string): Promise<any> {
  if (!idempotencyKey) return null;
  return strip(await (await collection()).findOne({ idempotencyKey }));
}

async function createIntent(params: Obj, idempotencyKey?: string): Promise<any> {
  const previous = await replay(idempotencyKey);
  if (previous) return previous;
  const id = newId("pi");
  return insert(
    {
      id,
      object: "payment_intent",
      amount: params.amount,
      currency: String(params.currency || "usd").toLowerCase(),
      customer: params.customer ?? null,
      description: params.description ?? null,
      metadata: params.metadata ?? {},
      payment_method: params.payment_method ?? null,
      payment_method_types: ["card"],
      status: params.confirm ? "succeeded" : "requires_payment_method",
      client_secret: `${id}_secret_${crypto.randomBytes(8).toString("hex")}`,
      created: now(),
    },
    idempotencyKey,
  );
}

export function createSimulatedStripe(): Stripe {
  const client = {
    customers: {
      async list({ email }: Obj = {}) {
        const found = await (await collection())
          .find({ object: "customer", ...(email ? { email } : {}) })
          .limit(1)
          .toArray();
        return { data: found.map(strip) };
      },
      async create(params: Obj) {
        return insert({
          id: newId("cus"),
          object: "customer",
          email: params.email ?? null,
          name: params.name ?? null,
          metadata: params.metadata ?? {},
          invoice_settings: { default_payment_method: null },
        });
      },
      async update(id: string, params: Obj) {
        return update(id, params);
      },
    },
    paymentIntents: {
      async create(params: Obj, options?: Obj) {
        return createIntent(params, options?.idempotencyKey);
      },
      async retrieve(id: string) {
        return get(id, "payment_intent");
      },
      async confirm(id: string, params: Obj = {}) {
        const intent = await get(id, "payment_intent");
        if (intent.status === "succeeded" || intent.status === "canceled") return intent;
        return update(id, {
          status: "succeeded",
          payment_method: params.payment_method ?? "pm_sim_card",
        });
      },
    },
    checkout: {
      sessions: {
        async create(params: Obj, options?: Obj) {
          const previous = await replay(options?.idempotencyKey);
          if (previous) return previous;
          const items: Obj[] = params.line_items ?? [];
          const amount = items.reduce(
            (sum, item) => sum + item.price_data.unit_amount * (item.quantity ?? 1),
            0,
          );
          const currency = items[0]?.price_data.currency ?? "usd";
          const intent = await createIntent({
            amount,
            currency,
            customer: params.customer,
            description: params.payment_intent_data?.description,
            metadata: params.payment_intent_data?.metadata,
          });
          const id = newId("cs");
          return insert(
            {
              id,
              object: "checkout.session",
              mode: params.mode,
              status: "open",
              payment_status: "unpaid",
              amount_total: amount,
              currency,
              customer: params.customer ?? null,
              client_reference_id: params.client_reference_id ?? null,
              metadata: params.metadata ?? {},
              payment_intent: intent.id,
              success_url: params.success_url,
              cancel_url: params.cancel_url,
              url: `${new URL(params.success_url).origin}/payment-simulator/${id}`,
              created: now(),
            },
            options?.idempotencyKey,
          );
        },
        async retrieve(id: string) {
          return get(id, "checkout.session");
        },
      },
    },
    paymentMethods: {
      async list() {
        return { data: [] };
      },
      async attach(id: string) {
        return { id, object: "payment_method", type: "card" };
      },
      async detach(id: string) {
        return { id, object: "payment_method", type: "card" };
      },
    },
    setupIntents: {
      async create() {
        const id = newId("seti");
        return { id, client_secret: `${id}_secret_sim`, status: "requires_payment_method" };
      },
    },
    refunds: {
      async create(params: Obj, options?: Obj) {
        const previous = await replay(options?.idempotencyKey);
        if (previous) return previous;
        const intent = await get(params.payment_intent, "payment_intent");
        if (intent.status !== "succeeded") {
          throw new Error("Only a successful payment can be refunded");
        }
        const earlier = await (await collection())
          .find({ object: "refund", payment_intent: intent.id })
          .toArray();
        const remaining =
          intent.amount - earlier.reduce((sum, refund) => sum + refund.amount, 0);
        const amount = params.amount ?? remaining;
        if (amount <= 0 || amount > remaining) {
          throw new Error("Refund amount exceeds the captured amount");
        }
        return insert(
          {
            id: newId("re"),
            object: "refund",
            amount,
            currency: intent.currency,
            payment_intent: intent.id,
            status: "succeeded",
            created: now(),
          },
          options?.idempotencyKey,
        );
      },
    },
    balance: {
      async retrieve() {
        return { object: "balance", available: [], pending: [] };
      },
    },
    webhooks: {
      // Accepting unsigned events would let anyone mark invoices as paid.
      constructEvent(): never {
        throw new Error("Webhooks are disabled while payments are simulated");
      },
    },
  };
  return client as unknown as Stripe;
}

export type SimulatedOutcome = "success" | "declined" | "cancel";

export async function getSimulatedPayment(id: string): Promise<any> {
  if (!isPaymentSimulationEnabled()) return null;
  const found = await (await collection()).findOne({
    _id: id as any,
    object: { $in: ["payment_intent", "checkout.session"] },
  });
  return strip(found);
}

/**
 * Apply the button pressed on the simulator page and return the event Stripe
 * would have sent, so the caller can settle it through the webhook code path.
 */
export async function resolveSimulatedPayment(
  id: string,
  outcome: SimulatedOutcome,
): Promise<{ object: any; event: { id: string; type: string; data: { object: any } } | null }> {
  const current = await getSimulatedPayment(id);
  if (!current) throw new Error("Simulated payment not found");

  const event = (type: string, object: any) => ({
    id: newId("evt"),
    type,
    data: { object },
  });

  if (current.object === "checkout.session") {
    if (current.status !== "open") return { object: current, event: null };
    // A declined card leaves a hosted checkout open for another attempt.
    if (outcome === "declined") return { object: current, event: null };
    if (outcome === "cancel") {
      await update(current.payment_intent, { status: "canceled" });
      const expired = await update(id, { status: "expired" });
      return { object: expired, event: event("checkout.session.expired", expired) };
    }
    await update(current.payment_intent, {
      status: "succeeded",
      payment_method: "pm_sim_card",
    });
    const paid = await update(id, { status: "complete", payment_status: "paid" });
    return { object: paid, event: event("checkout.session.completed", paid) };
  }

  if (current.status === "succeeded" || current.status === "canceled") {
    return { object: current, event: null };
  }
  const changes = {
    success: { status: "succeeded", payment_method: "pm_sim_card" },
    declined: {
      status: "requires_payment_method",
      last_payment_error: { message: "Card declined (simulated)" },
    },
    cancel: { status: "canceled" },
  }[outcome];
  const intent = await update(id, changes);
  const type = {
    success: "payment_intent.succeeded",
    declined: "payment_intent.payment_failed",
    cancel: "payment_intent.canceled",
  }[outcome];
  return { object: intent, event: event(type, intent) };
}
