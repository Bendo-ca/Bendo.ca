/**
 * PropertyPro - Tenant Notifications API
 * Handles fetching and managing payment notifications for tenants
 */

import { NextRequest } from "next/server";
import { Types } from "mongoose";
import PaymentNotification from "@/models/PaymentNotification";
import { Payment, User } from "@/models";
import {
  AuthenticatedAccessUser,
  createSuccessResponse as createApiSuccessResponse,
  createErrorResponse as createApiErrorResponse,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { tenantIdentityDAL } from "@/lib/dal/tenant-identity.dal";

export const dynamic = "force-dynamic";

// ============================================================================
// GET - Fetch tenant's payment notifications
// ============================================================================

export const GET = withPermissionAndDB("payment_portal")(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    context?: { tenantIdentityIds?: Types.ObjectId[] }
  ) => {
    try {
      const { searchParams } = new URL(request.url);
      const page = parseInt(searchParams.get("page") || "1");
      const limit = parseInt(searchParams.get("limit") || "12");
      const type = searchParams.get("type");
      const status = searchParams.get("status");

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/auth-sql");
        const rows = await mysqlQuery<any[]>(
          "SELECT * FROM notifications WHERE userId = ? ORDER BY createdAt DESC LIMIT ? OFFSET ?",
          [user.id, limit, (page - 1) * limit]
        );
        const countRows = await mysqlQuery<any[]>(
          "SELECT COUNT(*) as total FROM notifications WHERE userId = ?",
          [user.id]
        );
        const total = countRows?.[0]?.total || 0;
        const notifications = (rows || []).map((r) => ({
          _id: r.id,
          id: r.id,
          title: r.title,
          message: r.message,
          type: r.type,
          isRead: Boolean(r.isRead),
          readAt: r.readAt,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        }));
        return createApiSuccessResponse(
          {
            notifications,
            pagination: {
              page,
              limit,
              total,
              totalPages: Math.ceil(total / limit),
            },
          },
          "Notifications fetched successfully"
        );
      }

      const tenantIds = context?.tenantIdentityIds ?? [new Types.ObjectId(user.id)];
      const query: any = { tenantId: { $in: tenantIds } };

      if (type) {
        query.type = type;
      }

      if (status) {
        query.status = status;
      }

      const skip = (page - 1) * limit;

      const notifications = await PaymentNotification.find(query)
        .populate("paymentId", "amount type dueDate")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

      const total = await PaymentNotification.countDocuments(query);
      const totalPages = Math.ceil(total / limit);

      return createApiSuccessResponse<{
        notifications: typeof notifications;
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
        };
      }>(
        {
          notifications,
          pagination: {
            page,
            limit,
            total,
            totalPages,
          },
        },
        "Notifications fetched successfully"
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to fetch notifications";

      return createApiErrorResponse(errorMessage, 500, errorMessage);
    }
  }
);

// ============================================================================
// POST - Create a new notification (typically used by system)
// ============================================================================

export const POST = withPermissionAndDB([
  "payment_processing",
  "financial_management",
])(
  async (_user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const body = await request.json();
      const {
        tenantId,
        paymentId,
        type,
        scheduledDate,
        subject,
        message,
      } = body;

      if (
        !tenantId ||
        !paymentId ||
        !type ||
        !subject ||
        !message
      ) {
        return createApiErrorResponse(
          "Missing required fields",
          400,
          "Missing required fields"
        );
      }

      if (!["reminder", "overdue", "confirmation", "receipt"].includes(type)) {
        return createApiErrorResponse(
          "Invalid notification type",
          400,
          "Invalid notification type"
        );
      }

      const canonicalTenantId = await tenantIdentityDAL.resolveTenantUserId(
        tenantId
      );
      if (!canonicalTenantId) {
        return createApiErrorResponse(
          "Invalid tenant identity",
          400,
          "Invalid tenant identity"
        );
      }
      const [payment, tenant] = await Promise.all([
        Payment.findOne({
          _id: paymentId,
          tenantId: canonicalTenantId,
          deletedAt: null,
        }).select("_id"),
        User.findById(canonicalTenantId).select("email"),
      ]);
      if (!payment || !tenant?.email) {
        return createApiErrorResponse(
          "Payment does not belong to the selected tenant",
          400,
          "Payment does not belong to the selected tenant"
        );
      }

      const notification = new PaymentNotification({
        tenantId: canonicalTenantId,
        paymentId,
        type,
        status: "pending",
        scheduledDate: scheduledDate || new Date(),
        emailAddress: tenant.email,
        subject,
        message,
      });

      await notification.save();

      return createApiSuccessResponse<typeof notification>(
        notification,
        "Notification created successfully"
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to create notification";

      return createApiErrorResponse(errorMessage, 500, errorMessage);
    }
  }
);

// ============================================================================
// PUT - Mark notifications as read (bulk operation)
// ============================================================================

export const PUT = withPermissionAndDB("payment_portal")(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    context?: { tenantIdentityIds?: Types.ObjectId[] }
  ) => {
    try {
      const body = await request.json();
      const { notificationIds, markAsRead = true } = body;

      if (!notificationIds || !Array.isArray(notificationIds)) {
        return createApiErrorResponse(
          "Invalid notification IDs",
          400,
          "Invalid notification IDs"
        );
      }

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const { mysqlExecute } = await import("@/lib/auth-sql");
        let modifiedCount = 0;
        for (const id of notificationIds) {
          await mysqlExecute(
            "UPDATE notifications SET isRead = ?, readAt = ? WHERE id = ? AND userId = ?",
            [markAsRead ? 1 : 0, markAsRead ? new Date() : null, id, user.id]
          );
          modifiedCount++;
        }
        return createApiSuccessResponse<{ modifiedCount: number }>(
          { modifiedCount },
          `${modifiedCount} notifications updated successfully`
        );
      }

      const tenantIds = context?.tenantIdentityIds ?? [new Types.ObjectId(user.id)];
      const result = await PaymentNotification.updateMany(
        {
          _id: { $in: notificationIds },
          tenantId: { $in: tenantIds },
        },
        {
          $set: {
            isRead: markAsRead,
            readAt: markAsRead ? new Date() : null,
          },
        }
      );

      return createApiSuccessResponse<{ modifiedCount: number }>(
        {
          modifiedCount: result.modifiedCount,
        },
        `${result.modifiedCount} notifications updated successfully`
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to update notifications";

      return createApiErrorResponse(errorMessage, 500, errorMessage);
    }
  }
);

// ============================================================================
// DELETE - Delete notifications (bulk operation)
// ============================================================================

export const DELETE = withPermissionAndDB("payment_portal")(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    context?: { tenantIdentityIds?: Types.ObjectId[] }
  ) => {
    try {
      const { searchParams } = new URL(request.url);
      const notificationIds = searchParams.get("ids")?.split(",");
      const deleteAll = searchParams.get("all") === "true";

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const { mysqlExecute } = await import("@/lib/auth-sql");
        let deletedCount = 0;
        if (deleteAll) {
          await mysqlExecute("DELETE FROM notifications WHERE userId = ?", [user.id]);
          deletedCount = 1;
        } else if ((notificationIds?.length ?? 0) > 0) {
          for (const id of notificationIds!) {
            await mysqlExecute("DELETE FROM notifications WHERE id = ? AND userId = ?", [id, user.id]);
            deletedCount++;
          }
        }
        return createApiSuccessResponse<{ deletedCount: number }>(
          { deletedCount },
          `${deletedCount} notifications deleted successfully`
        );
      }

      let result;
      const tenantIds = context?.tenantIdentityIds ?? [new Types.ObjectId(user.id)];

      if (deleteAll) {
        result = await PaymentNotification.deleteMany({
          tenantId: { $in: tenantIds },
        });
      } else if ((notificationIds?.length ?? 0) > 0) {
        result = await PaymentNotification.deleteMany({
          _id: { $in: notificationIds },
          tenantId: { $in: tenantIds },
        });
      } else {
        return createApiErrorResponse(
          "No notifications specified for deletion",
          400,
          "No notifications specified for deletion"
        );
      }

      return createApiSuccessResponse<{ deletedCount: number }>(
        {
          deletedCount: result.deletedCount,
        },
        `${result.deletedCount} notifications deleted successfully`
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to delete notifications";

      return createApiErrorResponse(errorMessage, 500, errorMessage);
    }
  }
);
