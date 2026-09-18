import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { Mortgage, MortgagePayment } from "@/models";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { requirePropertyAccess, resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { toMinorUnits } from "@/lib/finance/money";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory } from "@/models/AuditLog";

const schema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  lenderName: z.string().trim().min(1).max(160),
  name: z.string().trim().min(1).max(160),
  accountLastFour: z.string().regex(/^\d{4}$/).optional(),
  originalPrincipal: z.coerce.number().positive().max(1_000_000_000),
  currentPrincipal: z.coerce.number().min(0).max(1_000_000_000),
  annualRatePercent: z.coerce.number().min(0).max(100),
  interestType: z.enum(["fixed", "variable"]),
  compoundingConvention: z.enum(["monthly", "semi_annual_not_in_advance", "annual"]),
  paymentFrequency: z.enum(["weekly", "accelerated_weekly", "biweekly", "accelerated_biweekly", "semimonthly", "monthly", "quarterly", "annual", "custom"]),
  customPaymentsPerYear: z.coerce.number().int().min(1).max(366).optional(),
  regularPayment: z.coerce.number().positive(),
  amortizationMonths: z.coerce.number().int().min(1).max(600),
  originalTermMonths: z.coerce.number().int().min(1).max(600),
  startDate: z.coerce.date(),
  termMaturityDate: z.coerce.date(),
  renewalDate: z.coerce.date().optional(),
  firstPaymentDate: z.coerce.date(),
  currency: z.string().length(3),
  status: z.enum(["draft", "active"]).default("draft"),
  notes: z.string().trim().max(2000).optional(),
  attachmentIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).max(20).default([]),
}).superRefine((value, context) => {
  if (value.termMaturityDate <= value.startDate) {
    context.addIssue({ code: "custom", path: ["termMaturityDate"], message: "Maturity date must follow the loan start date" });
  }
  if (value.paymentFrequency === "custom" && !value.customPaymentsPerYear) {
    context.addIssue({ code: "custom", path: ["customPaymentsPerYear"], message: "Custom frequency requires payments per year" });
  }
});

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const requested = request.nextUrl.searchParams.get("propertyId");
      const propertyIds = await resolvePropertyScope(user, requested ? [requested] : undefined);
      const mortgages = await Mortgage.find({
        organizationKey: SINGLE_COMPANY_KEY,
        propertyId: { $in: propertyIds },
      })
        .populate("propertyId", "name address")
        .sort({ status: 1, termMaturityDate: 1 })
        .lean();
      const ids = mortgages.map((mortgage) => mortgage._id);
      const paymentTotals = await MortgagePayment.aggregate([
        { $match: { mortgageId: { $in: ids }, status: "paid" } },
        { $group: { _id: "$mortgageId", principalMinor: { $sum: { $add: ["$principalMinor", "$additionalPrincipalMinor"] } }, interestMinor: { $sum: "$interestMinor" }, debtServiceMinor: { $sum: "$totalMinor" } } },
      ]);
      const totals = new Map(paymentTotals.map((item) => [String(item._id), item]));
      return createSuccessResponse(
        mortgages.map((mortgage) => ({ ...mortgage, paymentTotals: totals.get(String(mortgage._id)) || { principalMinor: 0, interestMinor: 0, debtServiceMinor: 0 } })),
        "Mortgages retrieved",
      );
    } catch (error) {
      return handleApiError(error);
    }
  },
);

export const POST = withPermissionAndDB("financial_mortgage_manage")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
      const parsed = schema.safeParse(await request.json());
      if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid mortgage", 400);
      const data = parsed.data;
      const propertyId = await requirePropertyAccess(user, data.propertyId);
      const mortgage = await Mortgage.create({
        ...data,
        organizationKey: SINGLE_COMPANY_KEY,
        propertyId,
        originalPrincipalMinor: Number(toMinorUnits(data.originalPrincipal)),
        currentPrincipalMinor: Number(toMinorUnits(data.currentPrincipal)),
        annualRateBasisPoints: Math.round(data.annualRatePercent * 100),
        regularPaymentMinor: Number(toMinorUnits(data.regularPayment)),
        currency: data.currency.toUpperCase(),
        createdBy: user.id,
        updatedBy: user.id,
      });
      await auditService.logEvent(
        {
          category: AuditCategory.FINANCIAL_MANAGEMENT,
          action: AuditAction.CREATE,
          description: "Mortgage created",
          resourceType: "mortgage",
          resourceId: String(mortgage._id),
          newValues: mortgage.toObject(),
          tags: ["financial", "mortgage"],
        },
        auditService.extractContextFromRequest(request, user),
      );
      return createSuccessResponse(mortgage, "Mortgage created", 201);
    } catch (error) {
      return handleApiError(error);
    }
  },
);
