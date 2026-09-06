/**
 * PropertyPro - Tenant Payments API
 * API endpoints for tenant payment management
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Payment } from "@/models";
import {
  AuthenticatedAccessUser,
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  withPermissionAndDB,
  parsePaginationParams,
} from "@/lib/api-utils";
import { Types } from "mongoose";
import { tenantScopeIds } from "@/lib/tenant-utils";
import { escapeRegex } from "@/lib/tenant-query";

// ============================================================================
// GET /api/tenant/payments - Get tenant's payments
// ============================================================================

export const GET = withPermissionAndDB("payment_portal")(
  async (user: AuthenticatedAccessUser, request: NextRequest, context?: { tenantIdentityIds?: Types.ObjectId[] }) => {
    try {
      const { searchParams } = new URL(request.url);

      // Parse pagination parameters
      const { page = 1, limit = 12 } = parsePaginationParams(searchParams);

      // Get filters
      const status = searchParams.get("status");
      const type = searchParams.get("type");
      const paymentMethod = searchParams.get("paymentMethod");
      const search = searchParams.get("search")?.trim();
      const startDate = searchParams.get("startDate");
      const endDate = searchParams.get("endDate");

      const possibleTenantIds = tenantScopeIds(
        context?.tenantIdentityIds,
        user.id
      );

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/mysql");
        let sql = "SELECT p.* FROM payments p LEFT JOIN tenants t ON p.tenantId = t.id WHERE (p.tenantId = ? OR t.userId = ?) AND (p.deletedAt IS NULL)";
        const sqlParams: any[] = [user.id, user.id];
        if (status && status !== "all") {
          sql += " AND p.status = ?";
          sqlParams.push(status.toUpperCase());
        }
        sql += " ORDER BY p.createdAt DESC";

        const rows = await mysqlQuery<any[]>(sql, sqlParams);
        const payments = (rows || []).map((p) => ({
          ...p,
          _id: p.id,
          amount: Number(p.amount) || 0,
        }));

        const totalPayments = payments.length;
        const totalPages = Math.ceil(totalPayments / limit) || 1;
        const offset = Math.max((page - 1) * limit, 0);
        const paged = payments.slice(offset, offset + limit);

        return createSuccessResponse({
          payments: paged,
          pagination: {
            page,
            limit,
            total: totalPayments,
            pages: totalPages,
          },
        });
      }

      const query: any = {
        tenantId: { $in: possibleTenantIds },
        deletedAt: null,
      };

      if (status && status !== "all") {
        // Handle multiple statuses separated by comma
        const statusArray = status.split(",").map((s) => s.trim());
        if (statusArray.length > 1) {
          query.status = { $in: statusArray };
        } else {
          query.status = status;
        }
      }

      if (type && type !== "all") {
        query.type = type;
      }

      if (paymentMethod && paymentMethod !== "all") {
        query.paymentMethod = paymentMethod;
      }

      if (search) {
        const safeSearch = escapeRegex(search.slice(0, 100));
        const match = { $regex: safeSearch, $options: "i" };
        query.$or = [
          { description: match },
          { notes: match },
          { stripePaymentIntentId: match },
          { paypalOrderId: match },
          { paypalCaptureId: match },
          { razorpayOrderId: match },
          { razorpayPaymentId: match },
          { paystackReference: match },
        ];
      }

      if (startDate || endDate) {
        const boundaries: Record<string, Date> = {};
        if (startDate) {
          const parsedStart = new Date(startDate);
          if (Number.isNaN(parsedStart.getTime())) {
            return createErrorResponse("Invalid start date", 400);
          }
          boundaries.$gte = parsedStart;
        }
        if (endDate) {
          const parsedEnd = new Date(endDate);
          if (Number.isNaN(parsedEnd.getTime())) {
            return createErrorResponse("Invalid end date", 400);
          }
          // Date inputs represent the whole selected day, not midnight only.
          parsedEnd.setUTCDate(parsedEnd.getUTCDate() + 1);
          boundaries.$lt = parsedEnd;
        }
        const paymentDate = { $ifNull: ["$paidDate", "$createdAt"] };
        query.$expr = {
          $and: Object.entries(boundaries).map(([operator, value]) => ({
            [operator]: [paymentDate, value],
          })),
        };
      }

      // Get payments with pagination and populate related data
      const payments = await Payment.find(query)
        .populate({
          path: "propertyId",
          select: "name address type",
        })
        .populate({
          path: "leaseId",
          select: "terms startDate endDate",
        })
        .populate({
          path: "invoiceId",
          select:
            "invoiceNumber issueDate dueDate status subtotal taxAmount totalAmount amountPaid balanceRemaining notes lineItems propertyId tenantId",
          populate: [
            { path: "propertyId", select: "name address" },
            { path: "tenantId", select: "firstName lastName email" },
          ],
        })
        .sort({ paidDate: -1, createdAt: -1, _id: -1 })
        .limit(limit)
        .skip((page - 1) * limit)
        .lean({ virtuals: true });

      const plainPayments = payments.map((payment) =>
        JSON.parse(JSON.stringify(payment))
      );

      const totalPayments = await Payment.countDocuments(query);
      const totalPages = Math.ceil(totalPayments / limit);

      return createSuccessResponse({
        payments: plainPayments,
        pagination: {
          page,
          limit,
          total: totalPayments,
          pages: totalPages,
        },
      });
    } catch (error) {
      return handleApiError(error, "Failed to fetch payments");
    }
  }
);
