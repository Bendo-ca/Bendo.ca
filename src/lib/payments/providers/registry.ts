/**
 * Bendo - Payment provider registry
 *
 * The single list of payment providers the generic routes can use. To add one,
 * implement `PaymentProvider` and add it to PROVIDERS (docs/payment-providers.md).
 */
import { sandboxProvider } from "./sandbox";
import type { PaymentProvider } from "./types";

const PROVIDERS: PaymentProvider[] = [sandboxProvider];

/** Providers that are switched on in this environment. */
export function listAvailablePaymentProviders(
  providers: PaymentProvider[] = PROVIDERS
): PaymentProvider[] {
  return providers.filter((provider) => provider.isAvailable());
}

/** One available provider by id, or undefined (unknown or switched off). */
export function getPaymentProvider(
  id: unknown,
  providers: PaymentProvider[] = PROVIDERS
): PaymentProvider | undefined {
  if (typeof id !== "string") return undefined;
  return listAvailablePaymentProviders(providers).find((provider) => provider.id === id);
}
