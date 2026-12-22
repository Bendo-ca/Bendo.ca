/**
 * Bendo - Owner account approval (administrators)
 *
 * POST { decision: "approved" | "rejected", notes? }
 *
 * An owner who registered through the public form cannot sign in until an
 * administrator approves the account here. The owner is told by email either
 * way. A rejection keeps the account (so the email stays reserved and the
 * sign-in screen can say why) and ends any session it might hold.
 */

export const dynamic = "force-dynamic";

import { NextRequest, after } from "next/server";
import { User } from "@/models";
import { ApprovalStatus, UserRole } from "@/types";
import {
  AuthenticatedAccessUser,
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  isValidObjectId,
  parseRequestBody,
  withRoleAndDB,
} from "@/lib/api-utils";
import { notifyOwnerAccountDecision } from "@/lib/services/approval-workflow.service";

export const POST = withRoleAndDB(UserRole.ADMIN)(
  async (
    _admin: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
  ) => {
    try {
      const { id } = await params;
      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid user ID", 400);
      }

      const { data: body } = await parseRequestBody(request);
      const decision = body?.decision;
      if (decision !== "approved" && decision !== "rejected") {
        return createErrorResponse(
          'decision must be "approved" or "rejected"',
          400,
        );
      }
      const notes =
        typeof body?.notes === "string" ? body.notes.slice(0, 1000) : undefined;

      const owner = await User.findById(id);
      if (!owner) return createErrorResponse("User not found", 404);
      if (owner.approvalStatus !== ApprovalStatus.PENDING) {
        return createErrorResponse(
          "This account is not waiting for approval",
          409,
        );
      }

      owner.approvalStatus =
        decision === "approved" ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;
      owner.approvalDecidedAt = new Date();
      await owner.save();

      if (decision === "rejected") {
        const { getMySqlPool } = await import("@/lib/mysql");
        await getMySqlPool().query("DELETE FROM sessions WHERE userId = ?", [id]);
      }

      after(() =>
        notifyOwnerAccountDecision(
          {
            _id: owner._id,
            firstName: owner.firstName,
            lastName: owner.lastName,
            email: owner.email,
          },
          decision,
          notes,
        ).catch((error) =>
          console.error("Owner decision notification failed:", error),
        ),
      );

      return createSuccessResponse(
        { id, approvalStatus: owner.approvalStatus },
        decision === "approved" ? "Account approved" : "Account rejected",
      );
    } catch (error) {
      return handleApiError(error);
    }
  },
);
