import connectDB from "@/lib/mongodb";
import { BankConnection, FinancialAutomationState, FinancialEntry, RecurringFinancialEntry } from "@/models";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { syncBankOfCanadaRates } from "@/lib/finance/bank-of-canada";
import { generateRecurringEntries } from "@/lib/finance/recurring";
import { syncPlaidConnection } from "@/lib/finance/plaid";

const STATE_KEY = "financial-automation";
const RUN_EVERY_MS = 15 * 60_000;
const LEASE_MS = 10 * 60_000;

export async function runFinancialAutomation(now = new Date()) {
  const recurring = await generateRecurringEntries(SINGLE_COMPANY_KEY, now);
  const currencies = [...new Set([
    ...(await FinancialEntry.distinct("currency", { organizationKey: SINGLE_COMPANY_KEY, currency: { $ne: "CAD" } })),
    ...(await RecurringFinancialEntry.distinct("currency", { organizationKey: SINGLE_COMPANY_KEY, currency: { $ne: "CAD" } })),
  ])];
  const start = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  const exchangeRates = currencies.length ? await syncBankOfCanadaRates(SINGLE_COMPANY_KEY, currencies, start, now.toISOString().slice(0, 10)) : { imported: 0 };
  const connections = await BankConnection.find({ organizationKey: SINGLE_COMPANY_KEY, provider: "plaid", status: { $ne: "disconnected" } }).select("_id").lean();
  const bankSync = { connections: connections.length, imported: 0, updated: 0, removed: 0, errors: [] as string[] };
  for (const connection of connections) {
    try {
      const result = await syncPlaidConnection(String(connection._id));
      bankSync.imported += result.imported;
      bankSync.updated += result.updated;
      bankSync.removed += result.removed;
    } catch (error) {
      bankSync.errors.push(`${connection._id}: ${error instanceof Error ? error.message : "sync failed"}`);
    }
  }
  return { recurring, exchangeRates, bankSync };
}

export async function runDueFinancialAutomation() {
  await connectDB();
  const now = new Date();
  let state;
  try {
    state = await FinancialAutomationState.findOneAndUpdate(
      { key: STATE_KEY, nextRunAt: { $lte: now }, $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lte: now } }] },
      { $set: { leaseUntil: new Date(now.getTime() + LEASE_MS), lastStartedAt: now }, $setOnInsert: { key: STATE_KEY, nextRunAt: now } },
      { upsert: true, new: true },
    );
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === 11000) return null;
    throw error;
  }
  if (!state) return null;
  try {
    const result = await runFinancialAutomation(now);
    await FinancialAutomationState.updateOne({ key: STATE_KEY }, { $set: { nextRunAt: new Date(Date.now() + RUN_EVERY_MS), leaseUntil: new Date(), lastCompletedAt: new Date(), lastError: undefined } });
    return result;
  } catch (error) {
    await FinancialAutomationState.updateOne({ key: STATE_KEY }, { $set: { nextRunAt: new Date(Date.now() + RUN_EVERY_MS), leaseUntil: new Date(), lastError: error instanceof Error ? error.message : "Financial automation failed" } });
    throw error;
  }
}

export function startFinancialAutomationWorker() {
  const globalState = globalThis as typeof globalThis & { __bendoFinancialWorker?: NodeJS.Timeout };
  if (globalState.__bendoFinancialWorker) return;
  const run = () => void runDueFinancialAutomation().catch((error) => console.error("Financial automation worker failed:", error));
  const initial = setTimeout(run, 10_000);
  initial.unref();
  globalState.__bendoFinancialWorker = setInterval(run, RUN_EVERY_MS);
  globalState.__bendoFinancialWorker.unref();
}
