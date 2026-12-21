"use client";

import { use } from "react";
import { SimulatedPaymentPanel } from "@/components/payments/simulated-payment-panel";

/** Replaces Stripe's hosted checkout page while payments are simulated. */
export default function PaymentSimulatorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <SimulatedPaymentPanel
        id={id}
        onResolved={(result, outcome) => {
          const url = outcome === "cancel" ? result.cancelUrl : result.successUrl;
          if (url) window.location.assign(url);
        }}
      />
    </main>
  );
}
