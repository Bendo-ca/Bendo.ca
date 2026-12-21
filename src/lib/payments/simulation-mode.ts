/** Server-side switch. Deliberately opt-in: nothing is simulated by default. */
export function isPaymentSimulationEnabled(): boolean {
  return process.env.PAYMENT_PROVIDER === "simulated";
}
