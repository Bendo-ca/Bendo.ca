import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { ExchangeRate } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";

const rateSchema = z.object({ baseCurrency: z.string().length(3), quoteCurrency: z.string().length(3), rate: z.coerce.number().positive(), rateDate: z.coerce.date(), source: z.string().trim().min(1).max(120) });
const schema = z.object({ rates: z.array(rateSchema).min(1).max(500) });

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(async (_user: AuthenticatedAccessUser, request: NextRequest) => {
  const currency = request.nextUrl.searchParams.get("currency")?.toUpperCase();
  const rates = await ExchangeRate.find({ organizationKey: SINGLE_COMPANY_KEY, ...(currency ? { quoteCurrency: currency } : {}) }).sort({ rateDate: -1 }).limit(500).lean();
  return createSuccessResponse(rates, "Exchange rates retrieved");
});

export const POST = withPermissionAndDB("financial_settings_manage")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid exchange rate", 400);
    const operations = parsed.data.rates.map((rate) => ({
      updateOne: {
        filter: { organizationKey: SINGLE_COMPANY_KEY, baseCurrency: rate.baseCurrency.toUpperCase(), quoteCurrency: rate.quoteCurrency.toUpperCase(), rateDate: rate.rateDate },
        update: { $setOnInsert: { rateMicros: Math.round(rate.rate * 1_000_000), source: rate.source, imported: true, createdBy: Types.ObjectId.isValid(user.id) ? new Types.ObjectId(user.id) : undefined } },
        upsert: true,
      },
    }));
    const result = await ExchangeRate.bulkWrite(operations, { ordered: false });
    return createSuccessResponse({ imported: result.upsertedCount, existing: parsed.data.rates.length - result.upsertedCount }, "Exchange rates imported");
  } catch (error) { return handleApiError(error); }
});
