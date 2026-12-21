export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { isPaymentSimulationEnabled } = await import("@/lib/payments/simulation-mode");
  if (isPaymentSimulationEnabled()) {
    console.warn("[paiements] MODE SIMULÉ actif (PAYMENT_PROVIDER=simulated) : aucun argent n'est encaissé et un locataire peut marquer sa facture payée. Ne jamais utiliser avec de vrais locataires.");
  }
  const { startFinancialAutomationWorker } = await import("@/lib/finance/financial-automation");
  startFinancialAutomationWorker();
}
