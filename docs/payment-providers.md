# Payment providers

Bendo has two ways to collect an online payment against an invoice.

1. **Built-in gateways** (Stripe, PayPal, Razorpay, Paystack). Each has its own routes under `/api/invoices/[id]/...` and `/api/payments/webhook/...`. With `PAYMENT_PROVIDER=simulated`, Stripe is replaced by a simulator that needs no keys and moves no money.
2. **The provider layer** (`src/lib/payments/providers`). One small contract that any new way of paying implements. This is where a new payment or transfer method goes, without touching accounting code.

## How a provider payment flows

```
Tenant                 Bendo                                   Provider
  | POST /api/invoices/:id/pay {provider, amount}                  |
  |----------------------> checks the payer and the amount         |
  |                        takes the invoice's single live slot     |
  |                        provider.begin() ---------------------->|
  |<---- {reference, url?, clientPayload?} (Payment is PENDING)    |
  |                                                                 |
  | payer completes the payment with the provider                  |
  |                                                                 |
  | POST /api/invoices/:id/pay/confirm {provider, reference}       |
  |----------------------> provider.confirm() -------------------->|
  |                        settleProviderPayment():                 |
  |                          PENDING -> PAID once, amount checked,  |
  |                          applied to the invoice                 |
  |                                                                 |
  |                        POST /api/payments/webhook/:provider <---| (optional, signed)
```

The confirmation and the notification can arrive in either order, or both: the payment is settled exactly once.

## Guarantees the shared code gives every provider

- One live checkout per invoice balance (a second start is reused or refused with 409).
- The payer must be the invoice's tenant, or staff; an owner can only pay or confirm invoices on their own properties.
- The amount a provider reports must equal the amount that was asked for (to the cent); otherwise nothing is settled and the call answers 409.
- A refunded or cancelled payment is never brought back to paid by a replayed event.
- Notifications are deduplicated by event id and released again if processing fails, so the provider's retry runs.
- A failed attempt frees the invoice for a new try.

## Adding a provider

1. Create `src/lib/payments/providers/<name>.ts` exporting a `PaymentProvider` (`types.ts`). Copy `sandbox.ts`: it is a complete working example.
   - `isAvailable()`: true only when its credentials are configured.
   - `begin()`: create the attempt at the provider; return its `reference` and, if it has one, a `redirectUrl`.
   - `confirm()`: ask the provider (or verify its proof) what happened; return `succeeded`, `failed` or `pending` and the amount collected.
   - `parseWebhook()` (optional): verify the provider's signature, throw `ProviderError(..., 400)` if it is wrong, return the event id and outcome.
2. Add its id to `ProviderId` in `types.ts`, to the `gatewayAttempt.provider` enum in `src/models/Payment.ts`, to the union in `src/types/index.ts` and to `InvoiceGatewayProvider` in `src/lib/payments/gateway-attempts.ts`.
3. Add it to `PROVIDERS` in `registry.ts`.
4. Write its unit tests next to `src/lib/tests/payment-provider-algorithms.test.ts`, and a step in `scripts/e2e-journey.mjs` if it can run without a network.

Never put secrets in `clientPayload`: it goes to the browser. Read credentials from environment variables or the existing settings, as the other gateways do.

## The sandbox provider

`sandbox` exists only while `PAYMENT_PROVIDER=simulated`. The payer confirms with `payload: { outcome: "success" | "failed" }`, which lets a tenant mark an invoice paid: never use it with real tenants. Its notifications are signed with `PAYMENT_SANDBOX_WEBHOOK_SECRET` (or a value derived from the auth secret), and unsigned ones are refused.

## Not covered yet

- **Refunds** for provider payments go through the manual refund path (the owner records the refund). A provider with its own refund API needs a case in `payment-refund.service.ts`.
- **Screens**: the tenant payment pages still use the built-in gateways. A new method needs a button that calls `GET /api/payments/providers` and then `/pay` and `/pay/confirm`.
- The built-in gateways are not moved onto the contract; they keep working as they are.
