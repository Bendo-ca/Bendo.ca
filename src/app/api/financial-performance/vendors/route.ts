import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { Vendor } from "@/models";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { auditFinancialChange } from "@/lib/finance/audit";
import { AuditAction } from "@/models/AuditLog";

const schema = z.object({
  name: z.string().trim().min(1).max(160), contactName: z.string().trim().max(120).optional(),
  email: z.string().email().optional(), phone: z.string().trim().max(40).optional(),
  taxNumber: z.string().trim().max(80).optional(), address: z.string().trim().max(500).optional(),
  categories: z.array(z.string().trim().max(60)).max(20).default([]), notes: z.string().trim().max(2000).optional(),
});

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(async (user: AuthenticatedAccessUser) =>
  // Owners only see the vendors they entered themselves.
  createSuccessResponse(await Vendor.find({ organizationKey: SINGLE_COMPANY_KEY, active: true, ...(user.ownerScope ? { createdBy: user.id } : {}) }).sort({ name: 1 }).lean(), "Vendors retrieved"));

export const POST = withPermissionAndDB("financial_transaction_create")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid vendor", 400);
    const vendor = await Vendor.create({ ...parsed.data, organizationKey: SINGLE_COMPANY_KEY, active: true, createdBy: user.id });
    await auditFinancialChange(request, user, AuditAction.CREATE, "vendor", String(vendor._id), "Vendor created", vendor.toObject());
    return createSuccessResponse(vendor, "Vendor created", 201);
  } catch (error) { return handleApiError(error); }
});
