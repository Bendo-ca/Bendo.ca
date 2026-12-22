/**
 * Bendo - Late Fee Processing API
 *
 * Drives the SAME per-lease opt-in engine as the invoice-status cron
 * (late-fee-automation.service). A lease without
 * terms.paymentConfig.lateFeeConfig.enabled is always skipped, and each
 * invoice receives at most one automated fee — this route can preview or
 * trigger a run early, never bill differently than the cron would.
 */

import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { Invoice, Lease } from "@/models";
import { InvoiceStatus } from "@/types";
import {
  LATE_FEE_NOT_ALLOWED_MESSAGE,
  lateFeesAllowed,
} from "@/lib/legal/quebec-policy";
import { lateFeeAutomationService } from "@/lib/services/late-fee-automation.service";
import {
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withPermissionAndDB,
  AuthenticatedAccessUser,
} from "@/lib/api-utils";

// ============================================================================
// POST /api/invoices/late-fees - Process late fees for eligible overdue invoices
// ============================================================================
/**
 * Runs the late-fee service. An owner without an explicit lease or property
 * is limited to their own properties, never the whole company.
 */
async function processLateFeesFor(
  user: AuthenticatedAccessUser,
  params: { dryRun?: boolean; leaseId?: string; propertyId?: string }
) {
  if (!user.ownerScope || params.leaseId || params.propertyId) {
    return lateFeeAutomationService.processLateFees(params);
  }
  const merged = {
    totalProcessed: 0,
    feesApplied: 0,
    totalFeeAmount: 0,
    skipped: 0,
    errors: [] as any[],
    applications: [] as any[],
  };
  for (const propertyId of user.ownerScope.propertyIds) {
    const partial: any = await lateFeeAutomationService.processLateFees({
      ...params,
      propertyId: String(propertyId),
    });
    merged.totalProcessed += partial.totalProcessed ?? 0;
    merged.feesApplied += partial.feesApplied ?? 0;
    merged.totalFeeAmount += partial.totalFeeAmount ?? 0;
    merged.skipped += partial.skipped ?? 0;
    merged.errors.push(...(partial.errors ?? []));
    merged.applications.push(...(partial.applications ?? []));
  }
  return merged;
}

export const POST = withPermissionAndDB("financial_management")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const body = await request.json().catch(() => ({}));
      const { dryRun = false, leaseId, propertyId } = body;

      if (leaseId && !Types.ObjectId.isValid(leaseId)) {
        return createErrorResponse("Invalid lease ID", 400);
      }
      if (propertyId && !Types.ObjectId.isValid(propertyId)) {
        return createErrorResponse("Invalid property ID", 400);
      }

      const result = await processLateFeesFor(user, {
        dryRun,
        leaseId,
        propertyId,
      });

      const message = dryRun
        ? `Late fee preview completed: ${result.feesApplied} fees would be applied`
        : `Late fee processing completed: ${result.feesApplied} fees applied`;

      return createSuccessResponse(
        {
          dryRun,
          summary: {
            totalProcessed: result.totalProcessed,
            feesApplied: result.feesApplied,
            totalFeeAmount: result.totalFeeAmount,
            skipped: result.skipped,
            errorCount: result.errors.length,
          },
          applications: result.applications,
          errors: result.errors.length > 0 ? result.errors : undefined,
        },
        message
      );
    } catch (error) {
      return handleApiError(error, "Failed to process late fees");
    }
  }
);

// ============================================================================
// GET /api/invoices/late-fees - Preview late fees / read a lease's fee config
// ============================================================================
export const GET = withPermissionAndDB("financial_management")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const { searchParams } = new URL(request.url);
      const leaseId = searchParams.get("leaseId");
      const preview = searchParams.get("preview") === "true";

      if (leaseId && !Types.ObjectId.isValid(leaseId)) {
        return createErrorResponse("Invalid lease ID", 400);
      }

      if (preview) {
        const result = await processLateFeesFor(user, {
          dryRun: true,
          leaseId: leaseId ?? undefined,
        });

        return createSuccessResponse(
          {
            preview: true,
            summary: {
              totalProcessed: result.totalProcessed,
              feesApplied: result.feesApplied,
              totalFeeAmount: result.totalFeeAmount,
              skipped: result.skipped,
            },
            applications: result.applications,
          },
          "Late fee preview generated"
        );
      }

      if (!leaseId) {
        return createErrorResponse(
          "Late fee configuration is per lease — pass ?leaseId=... (or ?preview=true for a portfolio preview)",
          400
        );
      }

      const lease = await Lease.findById(leaseId).select(
        "terms.paymentConfig.lateFeeConfig"
      );
      if (!lease) {
        return createErrorResponse("Lease not found", 404);
      }

      return createSuccessResponse(
        {
          leaseId,
          lateFeeConfig: lease.terms?.paymentConfig?.lateFeeConfig ?? null,
        },
        "Late fee configuration retrieved"
      );
    } catch (error) {
      return handleApiError(error, "Failed to get late fee information");
    }
  }
);

// ============================================================================
// PATCH /api/invoices/late-fees - Not implemented
// ============================================================================
export const PATCH = withPermissionAndDB("financial_management")(
  async () => {
    return createErrorResponse(
      "Updating late fee rules via this endpoint is not implemented. Late fees are configured per lease in terms.paymentConfig.lateFeeConfig.",
      501
    );
  }
);

// ============================================================================
// DELETE /api/invoices/late-fees - Not implemented
// ============================================================================
export const DELETE = withPermissionAndDB("financial_management")(
  async () => {
    return createErrorResponse(
      "Reversing late fees via this endpoint is not implemented.",
      501
    );
  }
);

// ============================================================================
// PUT /api/invoices/late-fees - Manual late fee application
// ============================================================================
export const PUT = withPermissionAndDB("financial_management")(
  async (_user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const body = await request.json();
      const { invoiceId, lateFeeAmount, reason } = body;

      if (!invoiceId || !Types.ObjectId.isValid(invoiceId)) {
        return createErrorResponse("Valid invoice ID is required", 400);
      }

      if (!lateFeeAmount || lateFeeAmount <= 0) {
        return createErrorResponse("Valid late fee amount is required", 400);
      }

      if (!lateFeesAllowed()) {
        return createErrorResponse(LATE_FEE_NOT_ALLOWED_MESSAGE, 409);
      }

      const invoice = await Invoice.findById(invoiceId);
      if (!invoice) {
        return createErrorResponse("Invoice not found", 404);
      }

      if (
        invoice.status === InvoiceStatus.CANCELLED ||
        invoice.status === InvoiceStatus.PAID
      ) {
        return createErrorResponse(
          `Cannot add a late fee to a ${invoice.status} invoice`,
          409
        );
      }

      await invoice.addLateFee(lateFeeAmount);

      return createSuccessResponse(
        {
          invoiceId,
          lateFeeAmount,
          newTotal: invoice.totalAmount,
          applied: true,
          reason,
        },
        "Manual late fee applied successfully"
      );
    } catch (error) {
      return handleApiError(error, "Failed to apply manual late fee");
    }
  }
);
