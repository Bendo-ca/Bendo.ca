import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { FinancialSettings } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { auditFinancialChange } from "@/lib/finance/audit";
import { AuditAction } from "@/models/AuditLog";

const schema = z.object({
  baseCurrency: z.string().length(3).transform((value) => value.toUpperCase()),
  timezone: z.string().trim().min(1).max(80),
  taxTrackingEnabled: z.boolean(),
  taxMode: z.enum(["actual", "user_entered", "estimated"]),
  estimatedTaxRatePercent: z.coerce.number().min(0).max(100).optional(),
});

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(async () => {
  const settings = await FinancialSettings.findOne({ organizationKey: SINGLE_COMPANY_KEY }).lean();
  return createSuccessResponse(settings || {
    baseCurrency: "CAD", timezone: "America/Toronto", taxTrackingEnabled: false, taxMode: "actual",
  }, "Financial settings retrieved");
});

export const PUT = withPermissionAndDB("financial_settings_manage")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid settings", 400);
    if (parsed.data.taxMode === "estimated" && parsed.data.estimatedTaxRatePercent === undefined) {
      return createErrorResponse("An estimated tax rate is required", 400);
    }
    const settings = await FinancialSettings.findOneAndUpdate(
      { organizationKey: SINGLE_COMPANY_KEY },
      { ...parsed.data, estimatedTaxRateBasisPoints: Math.round((parsed.data.estimatedTaxRatePercent || 0) * 100), updatedBy: user.id },
      { upsert: true, new: true, runValidators: true },
    );
    await auditFinancialChange(request, user, AuditAction.UPDATE, "financial_settings", SINGLE_COMPANY_KEY, "Financial settings updated", settings.toObject());
    return createSuccessResponse(settings, "Financial settings saved");
  } catch (error) { return handleApiError(error); }
});
