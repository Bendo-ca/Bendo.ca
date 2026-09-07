/**
 * PropertyPro - Tenant Dashboard API
 * API endpoint for tenant dashboard data
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import {
  Lease,
  Payment,
  Invoice,
  MaintenanceRequest,
  PaymentNotification,
} from "@/models";
import { Types } from "mongoose";
import {
  UserRole,
  LeaseStatus,
  PaymentStatus,
  InvoiceStatus,
  MaintenanceStatus,
} from "@/types";

import { UNPAID_INVOICE_STATUSES } from "@/lib/invoice/invoice-shared";
import { tenantScopeIds } from "@/lib/tenant-utils";
import {
  AuthenticatedAccessUser,
  createSuccessResponse as createApiSuccessResponse,
  createErrorResponse as createApiErrorResponse,
  withPermissionAndDB,
} from "@/lib/api-utils";

// Helper functions
function createSuccessResponse(
  data: any,
  message: string,
  status: number = 200
) {
  return createApiSuccessResponse(data, message);
}

function createErrorResponse(message: string, status: number = 400) {
  return createApiErrorResponse(message, status, message);
}

const ACTIVE_TENANT_LEASE_STATUSES = [
  LeaseStatus.ACTIVE,
  LeaseStatus.EXPIRED,
  LeaseStatus.PENDING,
  LeaseStatus.PENDING_SIGNATURE,
  LeaseStatus.TERMINATED,
  LeaseStatus.RENEWED,
];

function isUpcomingLeaseStatus(status: LeaseStatus): boolean {
  return (
    status === LeaseStatus.PENDING || status === LeaseStatus.PENDING_SIGNATURE
  );
}

// ============================================================================
// GET /api/tenant/dashboard - Get tenant dashboard data
// ============================================================================

export const GET = withPermissionAndDB("lease_view", {
  roles: [UserRole.TENANT],
})(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    context?: { tenantProfile?: any; tenantIdentityIds?: Types.ObjectId[] }
  ) => {
    try {
      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        try {
          const { mysqlQuery } = await import("@/lib/mysql");
          const leases = await mysqlQuery<any[]>(
            `SELECT l.*, p.name as propertyName, p.address as propertyAddress, p.city as propertyCity, p.postalCode as propertyPostalCode
             FROM leases l
             LEFT JOIN properties p ON l.propertyId = p.id
             LEFT JOIN tenants t ON l.tenantId = t.id
             WHERE (l.tenantId = ? OR t.userId = ?) AND (l.deletedAt IS NULL)
             ORDER BY l.createdAt DESC`,
            [user.id, user.id]
          );
          const maint = await mysqlQuery<any[]>(
            "SELECT * FROM maintenance_requests WHERE tenantId = ? ORDER BY createdAt DESC",
            [user.id]
          );
          const invoices = await mysqlQuery<any[]>(
            `SELECT i.* FROM invoices i
             LEFT JOIN tenants t ON i.tenantId = t.id
             WHERE (i.tenantId = ? OR t.userId = ?) AND (i.deletedAt IS NULL)
             ORDER BY i.dueDate DESC`,
            [user.id, user.id]
          );
          const payments = await mysqlQuery<any[]>(
            `SELECT p.* FROM payments p
             LEFT JOIN tenants t ON p.tenantId = t.id
             WHERE (p.tenantId = ? OR t.userId = ?) AND (p.deletedAt IS NULL)
             ORDER BY p.createdAt DESC`,
            [user.id, user.id]
          );

          const rawLease = leases?.[0] || null;
          const currentLease = rawLease
            ? {
                _id: rawLease.id,
                id: rawLease.id,
                leaseNumber: `LEA-${rawLease.id.substring(0, 8).toUpperCase()}`,
                status: rawLease.status,
                startDate: rawLease.startDate,
                endDate: rawLease.endDate,
                isActive: (rawLease.status || "").toUpperCase() === "ACTIVE",
                propertyId: {
                  _id: rawLease.propertyId,
                  id: rawLease.propertyId,
                  name: rawLease.propertyName || "Propriété",
                  address: {
                    street: rawLease.propertyAddress || "",
                    city: rawLease.propertyCity || "",
                    state: "QC",
                    zipCode: rawLease.propertyPostalCode || "",
                  },
                },
                terms: {
                  rentAmount: Number(rawLease.rentAmount) || 0,
                  securityDeposit: Number(rawLease.securityDeposit) || 0,
                  lateFee: 50,
                },
              }
            : null;

          return createSuccessResponse(
            {
              tenant: { _id: user.id, userId: user.id },
              lease: currentLease,
              currentLease: currentLease,
              allLeases: currentLease ? [currentLease] : [],
              activeLeases: leases || [],
              upcomingLeases: [],
              invoices: invoices || [],
              unpaidInvoices: (invoices || []).filter((i: any) => (i.status || "").toUpperCase() !== "PAID"),
              recentPayments: payments || [],
              recentMaintenance: maint || [],
              notifications: [],
              summary: {
                totalLeases: leases?.length || 0,
                activeLeases: (leases || []).filter((l: any) => (l.status || "").toUpperCase() === "ACTIVE").length,
                upcomingLeases: 0,
                expiredLeases: 0,
                totalPayments: payments?.length || 0,
                paidPayments: (payments || []).filter((p: any) => (p.status || "").toUpperCase() === "COMPLETED" || (p.status || "").toUpperCase() === "PAID").length,
                overduePayments: (invoices || []).filter((i: any) => (i.status || "").toUpperCase() === "OVERDUE").length,
                openMaintenanceRequests: (maint || []).filter((m: any) => (m.status || "").toUpperCase() === "OPEN").length,
                unreadNotifications: 0,
              },
              stats: {
                totalPaid: (payments || []).reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0),
                openMaintenance: (maint || []).filter((m: any) => (m.status || "").toUpperCase() === "OPEN").length,
                pendingInvoices: (invoices || []).filter((i: any) => (i.status || "").toUpperCase() !== "PAID").length,
              },
            },
            "Tenant dashboard data retrieved successfully"
          );
        } catch (e) {
          return createSuccessResponse(
            {
              tenant: { _id: user.id, userId: user.id },
              lease: null,
              currentLease: null,
              allLeases: [],
              activeLeases: [],
              upcomingLeases: [],
              invoices: [],
              unpaidInvoices: [],
              recentPayments: [],
              recentMaintenance: [],
              notifications: [],
              summary: {
                totalLeases: 0,
                activeLeases: 0,
                upcomingLeases: 0,
                expiredLeases: 0,
                totalPayments: 0,
                paidPayments: 0,
                overduePayments: 0,
                openMaintenanceRequests: 0,
                unreadNotifications: 0,
              },
              stats: { totalPaid: 0, openMaintenance: 0, pendingInvoices: 0 },
            },
            "Tenant dashboard fallback"
          );
        }
      }

      const tenantIds = tenantScopeIds(context?.tenantIdentityIds, user.id);
      const allLeases = await Lease.find({
        tenantId: { $in: tenantIds },
        status: {
          $in: ACTIVE_TENANT_LEASE_STATUSES,
        },
      })
        .populate("propertyId", "name address type")
        .sort({ startDate: -1 });

    // Calculate days until lease expiration for each lease
    const leasesWithExpiration = allLeases.map((lease) => {
      const today = new Date();
      const endDate = new Date(lease.endDate);
      const startDate = new Date(lease.startDate);
      const daysUntilExpiration = Math.ceil(
        (endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );
      const daysUntilStart = Math.ceil(
        (startDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );

      return {
        ...lease.toObject(),
        daysUntilExpiration,
        daysUntilStart,
        isActive: lease.status === LeaseStatus.ACTIVE,
        isUpcoming: isUpcomingLeaseStatus(lease.status),
        isExpired: lease.status === LeaseStatus.EXPIRED,
      };
    });

    // Get the current active lease (primary lease for dashboard)
    const currentLease =
      leasesWithExpiration.find((lease) => lease.isActive) ||
      leasesWithExpiration.find((lease) => lease.isUpcoming) ||
      null;

    // Get recent payments (last 6 months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      const recentPayments = await Payment.find({
        tenantId: { $in: tenantIds },
        createdAt: { $gte: sixMonthsAgo },
      })
        .sort({ dueDate: -1 })
        .limit(10);

      // Outstanding dues come from unpaid invoices — the invoice is the
      // canonical charge in v2.3, whereas Payment docs only record money
      // received (status PAID). Show the soonest-due unpaid invoices first,
      // including already-overdue ones.
      const unpaidInvoices = await Invoice.find({
        tenantId: { $in: tenantIds },
        status: { $in: UNPAID_INVOICE_STATUSES },
        deletedAt: null,
      })
        .sort({ dueDate: 1 })
        .limit(5)
        .lean();

      // Count overdue by date, not just the OVERDUE status flag (a background
      // job sets that status), so the count matches the date-based overdue
      // badges the tenant sees per invoice.
      const nowForOverdue = new Date();
      const overdueInvoiceCount = await Invoice.countDocuments({
        tenantId: { $in: tenantIds },
        deletedAt: null,
        $or: [
          { status: InvoiceStatus.OVERDUE },
          {
            status: { $in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIAL] },
            dueDate: { $lt: nowForOverdue },
          },
        ],
      });

    // Get maintenance requests (last 6 months)
      const maintenanceRequests = await MaintenanceRequest.find({
        tenantId: { $in: tenantIds },
        createdAt: { $gte: sixMonthsAgo },
      })
        .populate("assignedTo", "firstName lastName")
        .sort({ createdAt: -1 })
        .limit(10);

      const notifications = await PaymentNotification.find({
        tenantId: { $in: tenantIds },
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean();

    // Prepare dashboard data
    const dashboardData = {
      tenant: {
        _id: user.id,
        userId: user.id,
        tenantProfileId: context?.tenantProfile?._id ?? null,
      },
      currentLease: currentLease,
      allLeases: leasesWithExpiration,
      hasMultipleLeases: leasesWithExpiration.length > 1,
      recentPayments: recentPayments.map((payment) => ({
        _id: payment._id,
        amount: payment.amount,
        dueDate: payment.dueDate,
        paidDate: payment.paidDate,
        status: payment.status,
        type: payment.type,
      })),
      upcomingPayments: unpaidInvoices.map((invoice) => ({
        _id: invoice._id,
        amount: invoice.balanceRemaining ?? 0,
        dueDate: invoice.dueDate,
        type: invoice.category,
        status: invoice.status,
      })),
      maintenanceRequests: maintenanceRequests.map((request) => ({
        _id: request._id,
        title: request.title,
        description: request.description,
        priority: request.priority,
        status: request.status,
        createdAt: request.createdAt,
        assignedTo: request.assignedTo,
      })),
      notifications,
      summary: {
        totalLeases: leasesWithExpiration.length,
        activeLeases: leasesWithExpiration.filter((l) => l.isActive).length,
        upcomingLeases: leasesWithExpiration.filter((l) => l.isUpcoming).length,
        expiredLeases: leasesWithExpiration.filter((l) => l.isExpired).length,
        totalPayments: recentPayments.length,
        paidPayments: recentPayments.filter(
          (p) => p.status === PaymentStatus.PAID
        ).length,
        overduePayments: overdueInvoiceCount,
        openMaintenanceRequests: maintenanceRequests.filter(
          (r) => r.status !== MaintenanceStatus.COMPLETED
        ).length,
        unreadNotifications: notifications.filter(
          (notification) => !notification.isRead
        ).length,
      },
    };

      return createSuccessResponse(
        dashboardData,
        "Dashboard data retrieved successfully"
      );
    } catch (error) {
      return createErrorResponse("Failed to fetch tenant dashboard data", 500);
    }
  }
);
