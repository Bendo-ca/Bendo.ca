import { ExchangeRate } from "@/models";

export const RATE_SCALE = 1_000_000;

export function convertMinorUnits(amountMinor: number, rateMicros: number): number {
  const converted = (BigInt(amountMinor) * BigInt(rateMicros) + BigInt(RATE_SCALE / 2)) / BigInt(RATE_SCALE);
  const value = Number(converted);
  if (!Number.isSafeInteger(value)) throw new Error("Converted amount exceeds the supported range");
  return value;
}

export async function exchangeRateFor(
  organizationKey: string,
  currency: string,
  baseCurrency: string,
  date: Date,
) {
  if (currency === baseCurrency) return { rateMicros: RATE_SCALE, rateDate: date, source: "identity" };
  const rate = await ExchangeRate.findOne({
    organizationKey,
    baseCurrency,
    quoteCurrency: currency,
    rateDate: { $lte: date },
  }).sort({ rateDate: -1 }).lean();
  if (!rate) throw new Error(`No ${currency}/${baseCurrency} exchange rate is available for this date`);
  return rate;
}
