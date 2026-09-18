import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { Mortgage, MortgagePayment } from "@/models";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { requirePropertyAccess, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { generateMortgageSchedule } from "@/lib/finance/mortgage-calculator";
import { serializeMoney } from "@/lib/finance/money";

type RouteContext = { params: Promise<{ id: string }> };

export const GET = withPermissionAndDB(["financial_property_view", "financial_mortgage_manage"])(
  async (user: AuthenticatedAccessUser, _request: NextRequest, context: RouteContext) => {
    try {
      const { id } = await context.params;
      if (!Types.ObjectId.isValid(id)) return createErrorResponse("Mortgage not found", 404);
      const mortgage = await Mortgage.findOne({ _id: id, organizationKey: SINGLE_COMPANY_KEY }).lean();
      if (!mortgage) return createErrorResponse("Mortgage not found", 404);
      await requirePropertyAccess(user, String(mortgage.propertyId));
      const paymentsPerYear = mortgage.paymentFrequency.includes("weekly")
        ? 52
        : mortgage.paymentFrequency.includes("biweekly")
          ? 26
          : mortgage.paymentFrequency === "semimonthly"
            ? 24
            : mortgage.paymentFrequency === "quarterly"
              ? 4
              : mortgage.paymentFrequency === "annual"
                ? 1
                : mortgage.customPaymentsPerYear || 12;
      const projected = generateMortgageSchedule({
        principalMinor: BigInt(mortgage.currentPrincipalMinor),
        annualRateBasisPoints: mortgage.annualRateBasisPoints,
        amortizationPayments: Math.ceil((mortgage.amortizationMonths / 12) * paymentsPerYear),
        paymentFrequency: mortgage.paymentFrequency as Parameters<typeof generateMortgageSchedule>[0]["paymentFrequency"],
        compoundingConvention: mortgage.compoundingConvention,
        firstPaymentDate: mortgage.firstPaymentDate,
        regularPaymentMinor: BigInt(mortgage.regularPaymentMinor),
        customPaymentsPerYear: mortgage.customPaymentsPerYear,
      });
      const actual = await MortgagePayment.find({ mortgageId: mortgage._id, valueKind: { $in: ["actual", "imported"] } }).sort({ scheduledDate: 1 }).lean();
      const actualByDate = new Map(actual.map((payment) => [payment.scheduledDate.toISOString().slice(0, 10), payment]));
      const schedule = projected.map((line) => actualByDate.get(line.scheduledDate.toISOString().slice(0, 10)) || line);
      return createSuccessResponse(serializeMoney(schedule), "Mortgage schedule calculated");
    } catch (error) {
      return handleApiError(error);
    }
  },
);
