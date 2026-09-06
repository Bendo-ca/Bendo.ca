/**
 * PropertyPro - Tenant Invoices API
 * API endpoint for tenants to view their invoices
 */

import { NextRequest } from "next/server";
import { Invoice } from "@/models";
import { UserRole } from "@/types";
import { Types } from "mongoose";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withPermissionAndDB,
} from "@/lib/api-utils";
import {
  buildEffectiveOverdueInvoiceFilter,
  computeEffectiveInvoiceStatus,
  getInvoiceUnitNumber,
  UNPAID_INVOICE_STATUSES,
} from "@/lib/invoice/invoice-shared";
import { tenantScopeIds } from "@/lib/tenant-utils";

// GET /api/tenant/invoices - Get tenant's invoices
export const GET = withPermissionAndDB("payment_history", {
  roles: [UserRole.TENANT],
})(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    context?: { tenantIdentityIds?: Types.ObjectId[] }
  ) => {
    try {
      const { searchParams } = new URL(request.url);
      const parsedPage = Number.parseInt(searchParams.get("page") || "1", 10);
      const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
      // Same ceiling as parsePaginationParams — callers needing more than one
      // page must paginate (see fetchAllPages).
      const parsedLimit = Number.parseInt(searchParams.get("limit") || "12", 10);
      const limit = Math.min(
        Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 12,
        100
      );
      const status = searchParams.get("status");
      const leaseId = searchParams.get("leaseId");
      const sortBy = searchParams.get("sortBy") || "dueDate";
      const sortOrder = searchParams.get("sortOrder") || "desc";

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/mysql");
        let sql = `
          SELECT i.*, p.name as propertyName, p.address as propertyAddress, u.unitNumber
          FROM invoices i
          LEFT JOIN properties p ON i.propertyId = p.id
          LEFT JOIN units u ON i.unitId = u.id
          LEFT JOIN tenants t ON i.tenantId = t.id
          WHERE (i.tenantId = ? OR t.userId = ?) AND (i.deletedAt IS NULL)
        `;
        const sqlParams: any[] = [user.id, user.id];
        if (leaseId) {
          sql += " AND i.leaseId = ?";
          sqlParams.push(leaseId);
        }
        if (status === "unpaid") {
          sql += " AND (i.status = 'PENDING' OR i.status = 'OVERDUE' OR i.status = 'ISSUED' OR i.status = 'PARTIAL')";
        } else if (status === "overdue") {
          sql += " AND i.status = 'OVERDUE'";
        } else if (status && status !== "all") {
          sql += " AND i.status = ?";
          sqlParams.push(status.toUpperCase());
        }
        sql += " ORDER BY i.dueDate DESC";

        const rows = await mysqlQuery<any[]>(sql, sqlParams);
        const invs = (rows || []).map((inv) => {
          const amt = Number(inv.amount) || Number(inv.totalAmount) || 0;
          const paid = Number(inv.amountPaid) || 0;
          const rem =
            inv.balanceRemaining !== null && inv.balanceRemaining !== undefined
              ? Number(inv.balanceRemaining)
              : (inv.status || "").toLowerCase() === "paid"
              ? 0
              : Math.max(0, amt - paid);
          return {
            ...inv,
            _id: inv.id,
            amount: amt,
            totalAmount: amt,
            amountPaid: paid,
            balanceRemaining: rem,
            status: (inv.status || "PENDING").toLowerCase(),
            propertyId: inv.propertyId
              ? {
                  _id: inv.propertyId,
                  id: inv.propertyId,
                  name: inv.propertyName || "Propriété",
                  address: inv.propertyAddress || "",
                }
              : null,
            unitNumber: inv.unitNumber || undefined,
          };
        });

        const total = invs.length;
        const pages = Math.ceil(total / limit) || 1;
        const offset = Math.max((page - 1) * limit, 0);
        const paged = invs.slice(offset, offset + limit);

        const summary = {
          total,
          totalAmount: invs.reduce((sum, i) => sum + (i.totalAmount || 0), 0),
          amountPaid: invs.reduce((sum, i) => sum + (i.amountPaid || 0), 0),
          balanceRemaining: invs.reduce((sum, i) => sum + (i.balanceRemaining || 0), 0),
          byStatus: {
            scheduled: invs.filter((i) => i.status === "scheduled").length,
            issued: invs.filter((i) => i.status === "issued" || i.status === "pending").length,
            partial: invs.filter((i) => i.status === "partial").length,
            paid: invs.filter((i) => i.status === "paid").length,
            overdue: invs.filter((i) => i.status === "overdue").length,
            cancelled: invs.filter((i) => i.status === "cancelled").length,
          },
        };

        return createSuccessResponse(
          {
            invoices: paged,
            pagination: { page, limit, total, pages, hasNext: page < pages, hasPrev: page > 1 },
            summary,
          },
          "Invoices retrieved successfully"
        );
      }

      // Match every identity id (User _id + Tenant-profile _id) so a tenant's
      // drifted Invoice.tenantId records still appear — the same rule the
      // payment summary and dashboard use, so the Pay Rent list can't disagree
      // with the "amount owed" card above it.
      const tenantIds = tenantScopeIds(context?.tenantIdentityIds, user.id);

      const query: any = {
        tenantId: { $in: tenantIds },
        deletedAt: null,
      };

      if (leaseId) {
        if (!Types.ObjectId.isValid(leaseId)) {
          return createErrorResponse("Invalid lease ID", 400);
        }
        query.leaseId = new Types.ObjectId(leaseId);
      }

      if (status === "unpaid") {
        // Bounded server-side filter for the Pay Rent walk: only payable
        // invoices, so fetchAllPages is not walking the tenant's whole history.
        query.status = { $in: UNPAID_INVOICE_STATUSES };
      } else if (status === "overdue") {
        Object.assign(query, buildEffectiveOverdueInvoiceFilter());
      } else if (status && status !== "all") {
        query.status = status;
      }

      const skip = (page - 1) * limit;
      const sort: any = {};
      sort[sortBy] = sortOrder === "asc" ? 1 : -1;

      const [invoices, total, summarySource] = await Promise.all([
        Invoice.find(query)
          .populate(
            "propertyId",
            "name address units._id units.unitNumber"
          )
          .populate("leaseId", "startDate endDate unitId")
          .sort(sort)
          .skip(skip)
          .limit(limit)
          .lean(),
        Invoice.countDocuments(query),
        Invoice.find(query)
          .select(
            "status issueDate dueDate totalAmount amountPaid balanceRemaining"
          )
          .lean(),
      ]);

      const pages = Math.ceil(total / limit);
      const hasNext = page < pages;
      const hasPrev = page > 1;

      const now = new Date();
      const enrichedInvoices = invoices.map((invoice) => {
        const effectiveStatus = computeEffectiveInvoiceStatus(invoice, now);
        const unitNumber = getInvoiceUnitNumber(invoice);
        const property = invoice.propertyId as unknown;
        let propertySummary: unknown = property;
        if (property && typeof property === "object" && !Array.isArray(property)) {
          const { units: _units, ...withoutUnits } = property as unknown as Record<
            string,
            unknown
          >;
          propertySummary = withoutUnits;
        }
        let daysOverdue = undefined;
        if (effectiveStatus === "overdue" && invoice.dueDate) {
          const diffTime = now.getTime() - new Date(invoice.dueDate).getTime();
          daysOverdue = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        }
        return {
          ...invoice,
          propertyId: propertySummary,
          ...(unitNumber ? { unitNumber } : {}),
          status: effectiveStatus,
          daysOverdue,
        };
      });

      const effectiveSummarySource = summarySource.map((invoice) => ({
        ...invoice,
        status: computeEffectiveInvoiceStatus(invoice, now),
      }));

      const summary = {
        total: total,
        totalAmount: effectiveSummarySource.reduce(
          (sum, inv) => sum + (inv.totalAmount || 0),
          0
        ),
        amountPaid: effectiveSummarySource.reduce(
          (sum, inv) => sum + (inv.amountPaid || 0),
          0
        ),
        balanceRemaining: effectiveSummarySource.reduce(
          (sum, inv) => sum + (inv.balanceRemaining || 0),
          0
        ),
        byStatus: {
          scheduled: effectiveSummarySource.filter(
            (inv) => inv.status === "scheduled"
          ).length,
          issued: effectiveSummarySource.filter((inv) => inv.status === "issued")
            .length,
          partial: effectiveSummarySource.filter(
            (inv) => inv.status === "partial"
          ).length,
          paid: effectiveSummarySource.filter((inv) => inv.status === "paid")
            .length,
          overdue: effectiveSummarySource.filter(
            (inv) => inv.status === "overdue"
          ).length,
          cancelled: effectiveSummarySource.filter(
            (inv) => inv.status === "cancelled"
          ).length,
        },
      };

      return createSuccessResponse(
        {
          invoices: enrichedInvoices,
          pagination: {
            page,
            limit,
            total,
            pages,
            hasNext,
            hasPrev,
          },
          summary,
        },
        "Invoices retrieved successfully"
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);
