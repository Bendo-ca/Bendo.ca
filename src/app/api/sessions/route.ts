/**
 * PropertyPro - Sessions API Route
 * List tracked login sessions and bulk-terminate them
 */

import { NextRequest } from "next/server";
import { UserRole } from "@/types";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withPermissionAndDB,
  parsePaginationParams,
  isValidObjectId,
} from "@/lib/api-utils";
import mongoose from "mongoose";
import { auditService } from "@/lib/audit-service";
import { AuditCategory, AuditAction, AuditSeverity } from "@/models/AuditLog";
import { getAuthUserById } from "@/lib/auth-sql";
import {
  deleteSessionsByIds,
  deleteSessionsByUserId,
  listSessions,
} from "@/lib/session-sql";

// One boundary, not a 5min/30min pair: Better Auth rewrites a session row at
// most once per updateAge (24h, see better-auth.ts) and getSession never
// touches it in between, so `updatedAt` moves in day-sized steps. Minute-scale
// thresholds against that clock reported every real session as idle. "Active"
// here honestly means "seen within the last day".
const ACTIVE_THRESHOLD_MS = 24 * 60 * 60 * 1000;

// ============================================================================
// GET /api/sessions - Get active sessions
// ============================================================================

export const GET = withPermissionAndDB("user_view")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const _isOffline = !mongoose.connection.readyState;
      const { searchParams } = new URL(request.url);
      const paginationParams = parsePaginationParams(searchParams);
      const page = paginationParams.page ?? 1;
      const limit = paginationParams.limit ?? 12;
      const userId = searchParams.get("userId");
      const deviceType = searchParams.get("deviceType");
      const status = searchParams.get("status");

      if (userId && !isValidObjectId(userId)) {
        return createErrorResponse("Invalid user ID", 400);
      }

      if (user.isManager && !user.isAdmin && userId) {
        const targetUser = await getAuthUserById(userId);
        if (targetUser?.role === UserRole.ADMIN) {
          return createErrorResponse("Insufficient permissions", 403);
        }
      }

      const sessionData = await listSessions({
        page,
        limit,
        userId: user.isManager && !user.isAdmin && !userId ? null : userId,
        deviceType,
        status,
        activeThresholdMs: ACTIVE_THRESHOLD_MS,
      });

      const currentSessionId = user.sessionId;
      const sessions = sessionData.sessions.map((session) => ({
        id: session.id,
        userId: session.userId,
        userName:
          [session.userFirstName, session.userLastName]
            .filter(Boolean)
            .join(" ") || session.userEmail || "Unknown user",
        userEmail: session.userEmail ?? "",
        userRole: session.userRole ?? UserRole.TENANT,
        userAvatar: session.userAvatar,
        deviceType: session.deviceType,
        browser: session.browser,
        os: session.os,
        ipAddress: session.ipAddress ?? "Unknown",
        lastActivity: session.updatedAt,
        createdAt: session.createdAt,
        isCurrentSession: !!currentSessionId && session.id === currentSessionId,
      }));

      return createSuccessResponse({
        sessions,
        pagination: {
          page,
          limit,
          total: sessionData.totalCount,
          pages: Math.ceil(sessionData.totalCount / limit),
        },
        summary: {
          totalSessions: sessionData.totalCount,
          activeSessions: sessionData.activeCount,
          idleSessions: sessionData.idleCount,
        },
      });
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// DELETE /api/sessions - Bulk terminate sessions
// ============================================================================

export const DELETE = withPermissionAndDB("user_view")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      if (!user.isAdmin) {
        return createErrorResponse("Insufficient permissions", 403);
      }

      const { searchParams } = new URL(request.url);
      const sessionIds =
        searchParams.get("ids")?.split(",").filter(Boolean) || [];
      const userId = searchParams.get("userId");

      if (sessionIds.length === 0 && !userId) {
        return createErrorResponse("Session IDs or user ID required", 400);
      }

      if (userId && !isValidObjectId(userId)) {
        return createErrorResponse("Invalid user ID", 400);
      }

      if (!userId) {
        const invalidId = sessionIds.find((id) => !isValidObjectId(id));
        if (invalidId) {
          return createErrorResponse(`Invalid session ID: ${invalidId}`, 400);
        }
      }

      const terminatedCount = userId
        ? await deleteSessionsByUserId(userId)
        : await deleteSessionsByIds(sessionIds);

      await auditService.logEvent(
        {
          category: AuditCategory.SECURITY,
          action: AuditAction.LOGOUT,
          severity: AuditSeverity.MEDIUM,
          description: userId
            ? `Terminated all sessions (${terminatedCount}) for user ${userId}`
            : `Terminated ${terminatedCount} session(s)`,
          resourceType: userId ? "user" : undefined,
          resourceId: userId || undefined,
          details: { terminatedCount, sessionIds, userId },
          tags: ["security", "session_termination"],
        },
        auditService.extractContextFromRequest(request, user)
      );

      return createSuccessResponse(
        {
          terminatedCount,
          terminatedAt: new Date(),
          terminatedBy: user.email,
        },
        `Successfully terminated ${terminatedCount} session(s)`
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);

