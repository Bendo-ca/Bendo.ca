/**
 * Planificateur : appelle toutes les heures les tâches de l'application
 * (expiration des baux, émission des factures et frais de retard, rappels).
 *
 *   APP_INTERNAL_URL=http://app:3000 CRON_SECRET=... node scripts/cron-runner.mjs
 */
const BASE = process.env.APP_INTERNAL_URL || "http://localhost:3000";
const SECRET = process.env.CRON_SECRET;
if (!SECRET) throw new Error("CRON_SECRET is required");

const EVERY_MS = 60 * 60 * 1000;
const JOBS = ["check-leases", "invoice-status", "notifications"];

async function runAll() {
  for (const job of JOBS) {
    try {
      const response = await fetch(`${BASE}/api/cron/${job}`, {
        headers: { Authorization: `Bearer ${SECRET}` },
        signal: AbortSignal.timeout(10 * 60 * 1000),
      });
      console.log(`${new Date().toISOString()} ${job} -> ${response.status}`);
    } catch (error) {
      console.error(`${new Date().toISOString()} ${job} -> ${error.message}`);
    }
  }
}

if (process.argv.includes("--once")) {
  await runAll();
} else {
  await runAll();
  setInterval(runAll, EVERY_MS);
}
