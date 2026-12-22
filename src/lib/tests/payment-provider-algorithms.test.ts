import assert from "node:assert/strict";
import test from "node:test";

import {
  sandboxProvider,
  sandboxWebhookSecret,
  signSandboxPayload,
  verifySandboxSignature,
} from "@/lib/payments/providers/sandbox";
import {
  getPaymentProvider,
  listAvailablePaymentProviders,
} from "@/lib/payments/providers/registry";
import { amountsMatch, providerReferenceKey } from "@/lib/payments/providers/settlement";
import { ProviderError, type PaymentProvider } from "@/lib/payments/providers/types";

function withSimulation<T>(value: string | undefined, run: () => T): T {
  const previous = process.env.PAYMENT_PROVIDER;
  if (value === undefined) delete process.env.PAYMENT_PROVIDER;
  else process.env.PAYMENT_PROVIDER = value;
  try {
    return run();
  } finally {
    if (previous === undefined) delete process.env.PAYMENT_PROVIDER;
    else process.env.PAYMENT_PROVIDER = previous;
  }
}

test("the sandbox provider only exists when simulation is switched on", () => {
  withSimulation(undefined, () => {
    assert.equal(getPaymentProvider("sandbox"), undefined);
    assert.deepEqual(listAvailablePaymentProviders(), []);
  });
  withSimulation("simulated", () => {
    assert.equal(getPaymentProvider("sandbox")?.id, "sandbox");
    assert.equal(listAvailablePaymentProviders().length, 1);
  });
});

test("the registry ignores unknown or non-string provider ids", () => {
  withSimulation("simulated", () => {
    assert.equal(getPaymentProvider("stripe"), undefined);
    assert.equal(getPaymentProvider(undefined), undefined);
    assert.equal(getPaymentProvider({ id: "sandbox" }), undefined);
  });
});

test("a provider that reports itself unavailable is hidden", () => {
  const off: PaymentProvider = { ...sandboxProvider, isAvailable: () => false };
  const on: PaymentProvider = { ...sandboxProvider, isAvailable: () => true };
  assert.equal(getPaymentProvider("sandbox", [off]), undefined);
  assert.equal(getPaymentProvider("sandbox", [off, on]), on);
});

test("sandbox begin returns a fresh reference every time", async () => {
  const input = {
    paymentId: "p", invoiceId: "i", invoiceNumber: "INV-1", amount: 10, currency: "CAD",
    payer: { id: "u", email: "a@b.c", name: "A B" }, returnUrl: "x", cancelUrl: "y",
  };
  const first = await sandboxProvider.begin(input);
  const second = await sandboxProvider.begin(input);
  assert.match(first.reference, /^sbx_[0-9a-f]{20}$/);
  assert.notEqual(first.reference, second.reference);
});

test("sandbox confirm maps the payer's outcome and never invents an amount", async () => {
  const ok = await sandboxProvider.confirm({ reference: "r", expectedAmount: 42.5, payload: { outcome: "success" } });
  assert.deepEqual([ok.status, ok.amount], ["succeeded", 42.5]);
  const bad = await sandboxProvider.confirm({ reference: "r", expectedAmount: 42.5, payload: { outcome: "failed" } });
  assert.equal(bad.status, "failed");
  assert.equal(bad.amount, undefined);
  for (const payload of [{}, { outcome: "SUCCESS" }, { outcome: 1 }]) {
    const other = await sandboxProvider.confirm({ reference: "r", expectedAmount: 1, payload });
    assert.equal(other.status, "pending");
  }
});

test("webhook signatures fail closed", () => {
  const body = JSON.stringify({ id: "e1", reference: "sbx_1", status: "succeeded", amount: 10 });
  const secret = "s3cret";
  const signature = signSandboxPayload(body, secret);
  assert.equal(verifySandboxSignature(body, signature, secret), true);
  assert.equal(verifySandboxSignature(body + " ", signature, secret), false);
  assert.equal(verifySandboxSignature(body, signature, "other"), false);
  assert.equal(verifySandboxSignature(body, null, secret), false);
  assert.equal(verifySandboxSignature(body, signature, null), false);
  assert.equal(verifySandboxSignature(body, "not-hex", secret), false);
  assert.equal(verifySandboxSignature(body, signature.slice(2), secret), false);
});

test("the sandbox signing secret comes from configuration, never a built-in default", () => {
  assert.equal(sandboxWebhookSecret({}), null);
  assert.equal(sandboxWebhookSecret({ PAYMENT_SANDBOX_WEBHOOK_SECRET: "abc" }), "abc");
  const derived = sandboxWebhookSecret({ BETTER_AUTH_SECRET: "base" });
  assert.match(String(derived), /^[0-9a-f]{64}$/);
  assert.notEqual(derived, "base");
});

test("a signed sandbox notification is parsed, an unsigned one is refused", async () => {
  const previous = process.env.PAYMENT_SANDBOX_WEBHOOK_SECRET;
  process.env.PAYMENT_SANDBOX_WEBHOOK_SECRET = "unit-test-secret";
  try {
    const body = JSON.stringify({ id: "evt_1", reference: "sbx_9", status: "succeeded", amount: 25 });
    const signed = new Headers({ "x-sandbox-signature": signSandboxPayload(body, "unit-test-secret") });
    const event = await sandboxProvider.parseWebhook!({ rawBody: body, headers: signed });
    assert.equal(event?.eventId, "evt_1");
    assert.equal(event?.outcome.status, "succeeded");
    assert.equal(event?.outcome.amount, 25);

    await assert.rejects(
      sandboxProvider.parseWebhook!({ rawBody: body, headers: new Headers() }),
      (error: unknown) => error instanceof ProviderError && error.statusCode === 400,
    );
    const ignored = JSON.stringify({ hello: "world" });
    const noise = await sandboxProvider.parseWebhook!({
      rawBody: ignored,
      headers: new Headers({ "x-sandbox-signature": signSandboxPayload(ignored, "unit-test-secret") }),
    });
    assert.equal(noise, null);
  } finally {
    if (previous === undefined) delete process.env.PAYMENT_SANDBOX_WEBHOOK_SECRET;
    else process.env.PAYMENT_SANDBOX_WEBHOOK_SECRET = previous;
  }
});

test("provider references are namespaced and amounts are compared to the cent", () => {
  assert.equal(providerReferenceKey("sandbox", "abc"), "sandbox:abc");
  assert.equal(amountsMatch(100, 100), true);
  assert.equal(amountsMatch(100.1 + 0.2, 100.3), true);
  assert.equal(amountsMatch(100, 99.99), false);
  assert.equal(amountsMatch(100, undefined), false);
  assert.equal(amountsMatch(100, Number.NaN), false);
});
