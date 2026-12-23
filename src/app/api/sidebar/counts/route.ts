/**
 * Bendo - Sidebar Counts API
 * Provides real-time counts for sidebar navigation badges
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import {
  Announcement,
  ContactInquiry,
  Conversation,
  Invoice,
  Lease,
  MaintenanceRequest,
  Message,
  Notification,
  Ticket,
  User,
} from "@/models";
import {
  UserRole,
  LeaseStatus,
  MaintenancePriority,
  MaintenanceStatus,
  InvoiceStatus,
  TicketStatus,
  InquiryStatus,
} from "@/types";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  handleApiError,
  withPermissionAndDB,
} from "@/lib/api-utils";
import {
  buildNotificationVisibilityFilter,
  mergeNotificationFilters,
} from "@/lib/notification-visibility";
import {
  buildAnnouncementVisibilityFilter,
  buildTenantTicketFilter,
} from "@/lib/inbox-visibility";
import { Types } from "mongoose";

// ============================================================================
// GET /api/sidebar/counts - Get sidebar navigation counts
// ============================================================================

export async function GET(request: NextRequest) {
  const counts = {
    applications: 0,
    expiringLeases: 0,
    emergencyMaintenance: 0,
    overduePayments: 0,
    inbox: 0,
    messages: 0,
    notifications: 0,
    announcements: 0,
    updates: 0,
    tickets: 0,
    inquiries: 0,
    approvals: 0,
  };

  try {
    const { auth } = await import("@/lib/auth");
    const session = await auth();
    if (!session?.user) {
      return createSuccessResponse(counts, "Sidebar counts default");
    }

    const userRole = (session.user.role || "").toUpperCase();
    // Owners ("MANAGER") are excluded: the SQL fallback below counts the whole
    // company, and an owner must only ever see figures for their own properties.
    const canViewOperationalCounts = ["ADMIN", "LANDLORD", "PROPERTY_MANAGER"].includes(userRole);

    const mongoose = (await import("mongoose")).default;
    if (mongoose.connection.readyState !== 1) {
      try {
        const { mysqlQuery } = await import("@/lib/mysql");
        if (canViewOperationalCounts) {
          const appRows = await mysqlQuery<any[]>(
            "SELECT COUNT(*) as c FROM users WHERE role = 'TENANT' AND tenantStatus IN ('application_submitted', 'under_review')"
          );
          counts.applications = Number(appRows?.[0]?.c ?? 0);

          const leaseRows = await mysqlQuery<any[]>(
            "SELECT COUNT(*) as c FROM leases WHERE status = 'ACTIVE' AND endDate >= NOW() AND endDate <= DATE_ADD(NOW(), INTERVAL 30 DAY)"
          );
          counts.expiringLeases = Number(leaseRows?.[0]?.c ?? 0);

          const maintRows = await mysqlQuery<any[]>(
            "SELECT COUNT(*) as c FROM maintenance_requests WHERE priority = 'URGENT' AND status = 'OPEN'"
          );
          counts.emergencyMaintenance = Number(maintRows?.[0]?.c ?? 0);

          const invRows = await mysqlQuery<any[]>(
            "SELECT COUNT(*) as c FROM invoices WHERE status = 'OVERDUE'"
          );
          counts.overduePayments = Number(invRows?.[0]?.c ?? 0);
        }

        const annRows = await mysqlQuery<any[]>("SELECT COUNT(*) as c FROM announcements");
        counts.announcements = Number(annRows?.[0]?.c ?? 0);
        counts.updates = counts.announcements;
        counts.inbox = counts.applications + counts.updates;

        return createSuccessResponse(counts, "Sidebar counts retrieved successfully");
      } catch (e) {
        return createSuccessResponse(counts, "Sidebar counts fallback");
      }
    }

    // What an administrator still has to approve: owner accounts and listings.
    if (userRole === "ADMIN") {
      try {
        const { default: connectDB } = await import("@/lib/mongodb");
        await connectDB();
        const { User, Property } = await import("@/models");
        const { marketplaceEnabled } = await import("@/lib/marketplace/policy");
        const [accounts, properties] = await Promise.all([
          User.countDocuments({ approvalStatus: "pending", deletedAt: null }),
          marketplaceEnabled()
            ? Property.countDocuments({ approvalStatus: "pending", deletedAt: null })
            : Promise.resolve(0),
        ]);
        counts.approvals = accounts + properties;
      } catch {
        // A failed badge must never break the sidebar.
      }
    }

    return createSuccessResponse(counts, "Sidebar counts retrieved successfully");
  } catch (error) {
    return createSuccessResponse(counts, "Sidebar counts fallback");
  }
}
