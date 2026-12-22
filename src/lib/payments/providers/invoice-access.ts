/**
 * Bendo - Who may pay an invoice through a provider
 *
 * The checks every provider route shares: a signed-in user, the owner data
 * boundary, a real invoice, and (for tenants) one of their own. Returns either
 * a ready error response or the loaded invoice.
 */
import type { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { auth } from "@/lib/auth";
import connectDB from "@/lib/mongodb";
import { Invoice } from "@/models";
import { createErrorResponse } from "@/lib/api-utils";
import { resolveAccessProfile } from "@/lib/server-permissions";
import { guardOwnerSession } from "@/lib/owner-scope";
import { resolveTenantIdentityContext, isOwnedTenantId } from "@/lib/tenant-utils";

export interface AuthorizedInvoicePayment {
  userId: string;
  accessProfile: Awaited<ReturnType<typeof resolveAccessProfile>>;
  invoice: NonNullable<Awaited<ReturnType<typeof loadInvoice>>>;
  tenantRef: { _id: Types.ObjectId; email?: string; firstName?: string; lastName?: string };
}

async function loadInvoice(invoiceId: string) {
  return Invoice.findById(invoiceId)
    .populate("tenantId", "firstName lastName email")
    .populate("propertyId", "name");
}

export async function authorizeInvoicePayment(
  request: NextRequest,
  invoiceId: string
): Promise<{ response: NextResponse } | { ok: AuthorizedInvoicePayment }> {
  await connectDB();

  const session = await auth();
  if (!session?.user) {
    return { response: createErrorResponse("Authentication required", 401) };
  }
  const accessProfile = await resolveAccessProfile(session.user.role);
  const ownerBlock = await guardOwnerSession(session.user, accessProfile, request);
  if (ownerBlock) return { response: ownerBlock };

  if (!Types.ObjectId.isValid(invoiceId)) {
    return { response: createErrorResponse("Invalid invoice ID", 400) };
  }
  const invoice = await loadInvoice(invoiceId);
  if (!invoice) {
    return { response: createErrorResponse("Invoice not found", 404) };
  }

  const tenantRef = invoice.tenantId as unknown as AuthorizedInvoicePayment["tenantRef"] | null;
  if (!tenantRef?._id) {
    return {
      response: createErrorResponse(
        "Invoice tenant profile is unavailable. Please record this payment manually.",
        400
      ),
    };
  }

  // A tenant may hold the invoice under either identity id (User or Tenant
  // profile), so match the whole identity set.
  if (accessProfile.isTenant) {
    const identity = await resolveTenantIdentityContext(session.user.id);
    if (!isOwnedTenantId(tenantRef._id.toString(), identity?.tenantIdentityIds, session.user.id)) {
      return { response: createErrorResponse("Access denied", 403) };
    }
  }

  return { ok: { userId: session.user.id, accessProfile, invoice, tenantRef } };
}
