import { Types } from "mongoose";
import { ExchangeRate } from "@/models";

export async function syncBankOfCanadaRates(
  organizationKey: string,
  currencies: string[],
  startDate: string,
  endDate: string,
  createdBy?: string,
) {
  let imported = 0;
  for (const code of [...new Set(currencies.map((value) => value.toUpperCase()))]) {
    if (code === "CAD") continue;
    const series = `FX${code}CAD`;
    const url = `https://www.bankofcanada.ca/valet/observations/${series}/json?start_date=${startDate}&end_date=${endDate}`;
    const response = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`Bank of Canada did not return ${code} rates`);
    const payload = await response.json() as { observations?: Array<{ d: string; [key: string]: string | { v?: string } }> };
    for (const observation of payload.observations || []) {
      const value = observation[series];
      const rate = typeof value === "object" ? Number(value.v) : Number.NaN;
      if (!Number.isFinite(rate) || rate <= 0) continue;
      const result = await ExchangeRate.updateOne(
        { organizationKey, baseCurrency: "CAD", quoteCurrency: code, rateDate: new Date(`${observation.d}T00:00:00.000Z`) },
        { $setOnInsert: { rateMicros: Math.round(rate * 1_000_000), source: "Bank of Canada Valet", imported: true, createdBy: createdBy && Types.ObjectId.isValid(createdBy) ? new Types.ObjectId(createdBy) : undefined } },
        { upsert: true },
      );
      imported += result.upsertedCount;
    }
  }
  return { imported };
}
