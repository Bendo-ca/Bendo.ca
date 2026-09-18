import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { FinancialCategory, Property, RecurringFinancialEntry } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { requirePropertyAccess, resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { toMinorUnits } from "@/lib/finance/money";
import { FINANCIAL_CLASSIFICATIONS } from "@/lib/finance/types";
import { hasAnyPermission } from "@/lib/role-utils";
import { auditFinancialChange } from "@/lib/finance/audit";
import { AuditAction } from "@/models/AuditLog";

const schema = z.object({ propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/), unitId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(), categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/), classification: z.enum(FINANCIAL_CLASSIFICATIONS), description: z.string().trim().min(1).max(500), amountBeforeTax: z.coerce.number().min(0), tax: z.coerce.number().min(0).default(0), total: z.coerce.number().min(0), currency: z.string().length(3).default("CAD"), frequency: z.enum(["weekly", "biweekly", "semimonthly", "monthly", "quarterly", "annual"]), startDate: z.coerce.date(), endDate: z.coerce.date().optional(), creationMode: z.enum(["draft", "posted"]).default("draft") });

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(async (user: AuthenticatedAccessUser) => {
  const scope = await resolvePropertyScope(user);
  return createSuccessResponse(await RecurringFinancialEntry.find({ organizationKey: SINGLE_COMPANY_KEY, propertyId: { $in: scope } }).populate("propertyId categoryId", "name classification").sort({ nextGenerationDate: 1 }).lean(), "Recurring entries retrieved");
});

export const POST = withPermissionAndDB("financial_transaction_create")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid recurring entry", 400);
    const data = parsed.data;
    if (data.creationMode === "posted" && !hasAnyPermission(user.permissions, ["financial_transaction_approve", "financial_management"])) {
      return createErrorResponse("Posting recurring entries requires approval permission", 403);
    }
    const propertyId = await requirePropertyAccess(user, data.propertyId);
    const [property, category] = await Promise.all([Property.findById(propertyId).select("units._id").lean(), FinancialCategory.findOne({ _id: data.categoryId, organizationKey: SINGLE_COMPANY_KEY, active: true }).lean()]);
    if (!category || category.classification !== data.classification) return createErrorResponse("Financial category is invalid", 400);
    if (data.unitId && !property?.units?.some((unit) => String(unit._id) === data.unitId)) return createErrorResponse("Unit does not belong to the property", 400);
    const amounts = [data.amountBeforeTax, data.tax, data.total].map((value) => Number(toMinorUnits(value)));
    if (amounts[0] + amounts[1] !== amounts[2]) return createErrorResponse("Amount before tax plus tax must equal total", 400);
    const template = await RecurringFinancialEntry.create({ ...data, organizationKey: SINGLE_COMPANY_KEY, propertyId, amountBeforeTaxMinor: amounts[0], taxMinor: amounts[1], totalMinor: amounts[2], currency: data.currency.toUpperCase(), nextGenerationDate: data.startDate, status: "active", createdBy: user.id });
    await auditFinancialChange(request, user, AuditAction.CREATE, "recurring_financial_entry", String(template._id), "Recurring financial entry created", template.toObject());
    return createSuccessResponse(template, "Recurring entry created", 201);
  } catch (error) { return handleApiError(error); }
});
