/**
 * PropertyPro - Individual Session API Route
 * Get details for and terminate a single tracked session
 */

import { NextRequest } from "next/server";
import { UserRole } from "@/types";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withPermissionAndDB,
  isValidObjectId,
} from "@/lib/api-utils";
import mongoose from "mongoose";
import { resolveAccessProfile } from "@/lib/server-permissions";
import { auditService } from "@/lib/audit-service";
import { AuditCategory, AuditAction, AuditSeverity } from "@/models/AuditLog";
import { getSessionById } from "@/lib/session-sql";
import { getAuthUserById } from "@/lib/auth-sql";
import { getMySqlPool } from "@/lib/mysql";

// ============================================================================
// GET /api/sessions/[id] - Get session details
// ============================================================================

export const GET = withPermissionAndDB("user_view")(
  async (
    user: AuthenticatedAccessUser,
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const _isOffline = !mongoose.connection.readyState;
      const { id } = await params;

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid session ID", 400);
      }

      const session = await getSessionById(id);
      if (!session) {
        return createErrorResponse("Session not found", 404);
      }

      const isOwnSession = session.userId === user.id;
      if (!user.isAdmin && !user.isManager && !isOwnSession) {
        return createErrorResponse("Insufficient permissions", 403);
      }

      if (user.isManager && !user.isAdmin && !isOwnSession) {
        const targetUser = await getAuthUserById(session.userId);
        const targetAccess = await resolveAccessProfile(targetUser?.role);
        if (targetAccess.isAdmin) {
          return createErrorResponse("Insufficient permissions", 403);
        }
      }

      return createSuccessResponse({
        session: {
          id: session.id,
          userId: session.userId,
          userName:
            [session.userFirstName, session.userLastName]
              .filter(Boolean)
              .join(" ") || session.userEmail || "Unknown user",
          userEmail: session.userEmail ?? "",
          userRole: session.userRole ?? UserRole.TENANT,
          deviceType: session.deviceType,
          browser: session.browser,
          os: session.os,
          ipAddress: session.ipAddress ?? "Unknown",
          lastActivity: session.updatedAt,
          createdAt: session.createdAt,
          isRevoked: Boolean(session.isRevoked),
        },
      });
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// DELETE /api/sessions/[id] - Terminate a session
// ============================================================================

export const DELETE = withPermissionAndDB("user_view")(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid session ID", 400);
      }

      const session = await getSessionById(id);
      if (!session) {
        return createErrorResponse("Session not found", 404);
      }

      const isOwnSession = session.userId === user.id;
      if (!user.isAdmin && !isOwnSession) {
        return createErrorResponse("Insufficient permissions", 403);
      }

      const [result] = await getMySqlPool().execute(
        "DELETE FROM sessions WHERE id = ?",
        [id],
      );
      const terminatedCount = Number((result as any).affectedRows ?? 0);

      await auditService.logEvent(
        {
          category: AuditCategory.SECURITY,
          action: AuditAction.LOGOUT,
          severity: AuditSeverity.MEDIUM,
          description: isOwnSession
            ? "User terminated their own session"
            : "Session terminated by administrator",
          resourceType: "user",
          resourceId: session.userId,
          details: {
            sessionId: id,
            deviceType: session.deviceType,
            browser: session.browser,
            ipAddress: session.ipAddress,
          },
          tags: ["security", "session_termination"],
        },
        auditService.extractContextFromRequest(request, user)
      );

      return createSuccessResponse(
        {
          sessionId: id,
          terminatedAt: new Date(),
          terminatedBy: user.email,
        },
        "Session terminated successfully"
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);

