import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { Property, UnitFinancialPeriod } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { requirePropertyAccess, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { toMinorUnits } from "@/lib/finance/money";
import { auditFinancialChange } from "@/lib/finance/audit";
import { AuditAction } from "@/models/AuditLog";

const schema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/), unitId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  effectiveFrom: z.coerce.date(), effectiveTo: z.coerce.date().optional(), monthlyRent: z.coerce.number().min(0).max(10000000),
  currency: z.string().length(3).default("CAD"), rentable: z.boolean().default(true), notes: z.string().trim().max(500).optional(),
}).refine((value) => !value.effectiveTo || value.effectiveTo >= value.effectiveFrom, { message: "End date must follow start date" });

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    const property = request.nextUrl.searchParams.get("propertyId");
    if (!property) return createErrorResponse("Property is required", 400);
    const propertyId = await requirePropertyAccess(user, property);
    return createSuccessResponse(await UnitFinancialPeriod.find({ organizationKey: SINGLE_COMPANY_KEY, propertyId }).sort({ unitId: 1, effectiveFrom: 1 }).lean(), "Unit rent history retrieved");
  } catch (error) { return handleApiError(error); }
});

export const POST = withPermissionAndDB("financial_settings_manage")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid rent period", 400);
    const data = parsed.data;
    const propertyId = await requirePropertyAccess(user, data.propertyId);
    const property = await Property.findById(propertyId).select("units._id").lean();
    if (!property?.units?.some((unit) => String(unit._id) === data.unitId)) return createErrorResponse("Unit does not belong to the property", 400);
    const overlap = await UnitFinancialPeriod.exists({
      organizationKey: SINGLE_COMPANY_KEY, propertyId, unitId: data.unitId,
      effectiveFrom: { $lte: data.effectiveTo || new Date("9999-12-31") },
      $or: [{ effectiveTo: { $exists: false } }, { effectiveTo: { $gte: data.effectiveFrom } }],
    });
    if (overlap) return createErrorResponse("This period overlaps an existing rent period", 409);
    const period = await UnitFinancialPeriod.create({ ...data, organizationKey: SINGLE_COMPANY_KEY, propertyId, monthlyRentMinor: Number(toMinorUnits(data.monthlyRent)), currency: data.currency.toUpperCase(), source: "manual", createdBy: user.id });
    await auditFinancialChange(request, user, AuditAction.CREATE, "unit_rent_period", String(period._id), "Unit rent period created", period.toObject());
    return createSuccessResponse(period, "Unit rent period created", 201);
  } catch (error) { return handleApiError(error); }
});
