import type { NextRequest } from "next/server";
import type { AuthenticatedAccessUser } from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "./access";
import type {
  FinancialCalculationContext,
  FinancialValueKind,
  ReportingBasis,
} from "./types";

function validDate(value: string | null, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw Object.assign(new Error("Invalid reporting date"), { statusCode: 400 });
  }
  return parsed;
}

export async function parseFinancialContext(
  user: AuthenticatedAccessUser,
  request: NextRequest,
): Promise<FinancialCalculationContext> {
  const params = request.nextUrl.searchParams;
  const now = new Date();
  const defaultStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const defaultEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  const startDate = validDate(params.get("startDate"), defaultStart);
  const endDate = validDate(params.get("endDate"), defaultEnd);
  if (endDate < startDate) {
    throw Object.assign(new Error("Reporting end date must be on or after the start date"), { statusCode: 400 });
  }
  if (endDate.getTime() - startDate.getTime() > 10 * 366 * 86_400_000) {
    throw Object.assign(new Error("Reporting periods cannot exceed ten years"), { statusCode: 400 });
  }

  const basisValue = params.get("basis") || "accrual";
  if (basisValue !== "cash" && basisValue !== "accrual") {
    throw Object.assign(new Error("Reporting basis must be cash or accrual"), { statusCode: 400 });
  }
  const requested = (params.get("propertyIds") || params.get("propertyId") || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const propertyIds = await resolvePropertyScope(user, requested);
  const view = params.get("view") || "actual";
  const valueKinds: FinancialValueKind[] =
    view === "projected"
      ? ["projected", "estimated", "budgeted"]
      : view === "combined"
        ? ["actual", "imported", "user_entered", "projected", "estimated", "budgeted"]
        : ["actual", "imported", "user_entered", "system_calculated"];

  return {
    organizationKey: SINGLE_COMPANY_KEY,
    propertyIds: propertyIds.map(String),
    startDate,
    endDate,
    basis: basisValue as ReportingBasis,
    valueKinds,
    currency: (params.get("currency") || "CAD").toUpperCase(),
    timezone: params.get("timezone") || "America/Toronto",
    includePortfolioAccounts: user.isAdmin && requested.length === 0,
  };
}
