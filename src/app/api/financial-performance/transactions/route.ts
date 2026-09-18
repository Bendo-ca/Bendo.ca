import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { FinancialCategory, FinancialEntry, FinancialSettings, Lease, Property, Vendor } from "@/models";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { requirePropertyAccess, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { financialEntrySchema } from "@/lib/finance/validation";
import { toMinorUnits } from "@/lib/finance/money";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory } from "@/models/AuditLog";
import { convertMinorUnits, exchangeRateFor } from "@/lib/finance/exchange-rates";

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const params = request.nextUrl.searchParams;
      const propertyId = params.get("propertyId");
      if (!propertyId) return createErrorResponse("Property is required", 400);
      const propertyObjectId = await requirePropertyAccess(user, propertyId);
      const page = Math.max(1, Number(params.get("page") || 1));
      const limit = Math.min(100, Math.max(1, Number(params.get("limit") || 25)));
      const query: Record<string, unknown> = {
        organizationKey: SINGLE_COMPANY_KEY,
        propertyId: propertyObjectId,
        deletedAt: { $exists: false },
      };
      if (params.get("classification")) query.classification = params.get("classification");
      if (params.get("status")) query.status = params.get("status");
      const [records, total] = await Promise.all([
        FinancialEntry.find(query)
          .populate("categoryId", "name code classification")
          .sort({ transactionDate: -1, _id: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        FinancialEntry.countDocuments(query),
      ]);
      return createSuccessResponse(records, "Financial transactions retrieved", {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      });
    } catch (error) {
      return handleApiError(error);
    }
  },
);

export const POST = withPermissionAndDB("financial_transaction_create")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      if (!Types.ObjectId.isValid(user.id)) {
        return createErrorResponse("Financial user identity is not linked", 409);
      }
      const parsed = financialEntrySchema.safeParse(await request.json());
      if (!parsed.success) {
        return createErrorResponse(parsed.error.issues[0]?.message || "Invalid transaction", 400);
      }
      const data = parsed.data;
      const propertyId = await requirePropertyAccess(user, data.propertyId);
      const [property, category] = await Promise.all([
        Property.findById(propertyId).select("units._id").lean(),
        FinancialCategory.findOne({
          _id: data.categoryId,
          organizationKey: SINGLE_COMPANY_KEY,
          active: true,
        }).lean(),
      ]);
      if (!category) return createErrorResponse("Financial category not found", 400);
      if (category.classification !== data.classification) {
        return createErrorResponse("Category classification does not match the transaction", 400);
      }
      if (data.unitId && !property?.units?.some((unit) => String(unit._id) === data.unitId)) {
        return createErrorResponse("Unit does not belong to the selected property", 400);
      }
      if (data.leaseId) {
        const lease = await Lease.exists({ _id: data.leaseId, propertyId });
        if (!lease) return createErrorResponse("Lease does not belong to the selected property", 400);
      }
      if (data.vendorId && !(await Vendor.exists({ _id: data.vendorId, organizationKey: SINGLE_COMPANY_KEY, active: true }))) {
        return createErrorResponse("Vendor not found", 400);
      }
      const amountBeforeTaxMinor = Number(toMinorUnits(data.amountBeforeTax));
      const taxMinor = Number(toMinorUnits(data.tax));
      const totalMinor = Number(toMinorUnits(data.total));
      const amountPaidMinor = Number(toMinorUnits(data.amountPaid));
      if (amountBeforeTaxMinor + taxMinor !== totalMinor) {
        return createErrorResponse("Amount before tax plus tax must equal the total", 400);
      }
      if (amountPaidMinor > totalMinor) {
        return createErrorResponse("Amount paid cannot exceed the transaction total", 400);
      }
      const settings = await FinancialSettings.findOne({ organizationKey: SINGLE_COMPANY_KEY }).lean();
      const baseCurrency = settings?.baseCurrency || "CAD";
      let rate;
      try {
        rate = await exchangeRateFor(SINGLE_COMPANY_KEY, data.currency.toUpperCase(), baseCurrency, data.transactionDate);
      } catch (error) {
        return createErrorResponse(error instanceof Error ? error.message : "Exchange rate unavailable", 400);
      }
      const entry = await FinancialEntry.create({
        ...data,
        organizationKey: SINGLE_COMPANY_KEY,
        propertyId,
        amountBeforeTaxMinor,
        taxMinor,
        totalMinor,
        amountPaidMinor,
        baseCurrency,
        exchangeRateMicros: rate.rateMicros,
        exchangeRateDate: rate.rateDate,
        exchangeRateSource: rate.source,
        baseAmountBeforeTaxMinor: convertMinorUnits(amountBeforeTaxMinor, rate.rateMicros),
        baseTaxMinor: convertMinorUnits(taxMinor, rate.rateMicros),
        baseTotalMinor: convertMinorUnits(totalMinor, rate.rateMicros),
        baseAmountPaidMinor: convertMinorUnits(amountPaidMinor, rate.rateMicros),
        status: "draft",
        createdBy: user.id,
      });
      await auditService.logEvent(
        {
          category: AuditCategory.FINANCIAL_MANAGEMENT,
          action: AuditAction.CREATE,
          description: "Financial transaction created",
          resourceType: "financial_entry",
          resourceId: String(entry._id),
          newValues: entry.toObject(),
          tags: ["financial", "transaction"],
        },
        auditService.extractContextFromRequest(request, user),
      );
      return createSuccessResponse(entry, "Financial transaction created", 201);
    } catch (error) {
      return handleApiError(error);
    }
  },
);
