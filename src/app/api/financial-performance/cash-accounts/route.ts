import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { CashAccount } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { requirePropertyAccess, resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { toMinorUnits } from "@/lib/finance/money";
import { auditFinancialChange } from "@/lib/finance/audit";
import { AuditAction } from "@/models/AuditLog";

const schema = z.object({ propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(), name: z.string().trim().min(1).max(120), institution: z.string().trim().max(120).optional(), accountLastFour: z.string().regex(/^\d{4}$/).optional(), currency: z.string().length(3).default("CAD"), openingBalance: z.coerce.number(), openingBalanceDate: z.coerce.date() });

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(async (user: AuthenticatedAccessUser) => {
  const scope = await resolvePropertyScope(user);
  const records = await CashAccount.find({ organizationKey: SINGLE_COMPANY_KEY, ...(user.isAdmin ? { $or: [{ propertyId: { $in: scope } }, { propertyId: { $exists: false } }] } : { propertyId: { $in: scope } }), active: true }).populate("propertyId", "name").sort({ name: 1 }).lean();
  return createSuccessResponse(records, "Cash accounts retrieved");
});

export const POST = withPermissionAndDB("financial_settings_manage")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid cash account", 400);
    const propertyId = parsed.data.propertyId ? await requirePropertyAccess(user, parsed.data.propertyId) : undefined;
    if (!propertyId && !user.isAdmin) return createErrorResponse("Portfolio accounts require portfolio access", 403);
    const account = await CashAccount.create({ ...parsed.data, organizationKey: SINGLE_COMPANY_KEY, propertyId, openingBalanceMinor: Number(toMinorUnits(parsed.data.openingBalance)), currency: parsed.data.currency.toUpperCase(), active: true, createdBy: user.id });
    await auditFinancialChange(request, user, AuditAction.CREATE, "cash_account", String(account._id), "Cash account created", account.toObject());
    return createSuccessResponse(account, "Cash account created", 201);
  } catch (error) { return handleApiError(error); }
});
