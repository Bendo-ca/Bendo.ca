/**
 * Bendo - Property listing approval (administrators)
 *
 * POST { decision: "approved" | "rejected", notes? }
 *
 * A property created by an owner is hidden from the public site until an
 * administrator approves it here. The owner is told by email and in-app.
 */

export const dynamic = "force-dynamic";

import { NextRequest, after } from "next/server";
import { Property, User } from "@/models";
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
import { notifyPropertyDecision } from "@/lib/services/approval-workflow.service";

export const POST = withRoleAndDB(UserRole.ADMIN)(
  async (
    _admin: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
  ) => {
    try {
      const { id } = await params;
      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid property ID", 400);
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

      const property = await Property.findById(id);
      if (!property) return createErrorResponse("Property not found", 404);
      if (property.approvalStatus !== ApprovalStatus.PENDING) {
        return createErrorResponse(
          "This property is not waiting for approval",
          409,
        );
      }

      property.approvalStatus =
        decision === "approved" ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;
      property.approvalDecidedAt = new Date();
      if (notes) property.approvalNotes = notes;
      await property.save();

      const owner = await User.findById(property.ownerId)
        .select("_id firstName lastName email")
        .lean<{ _id: unknown; firstName?: string; lastName?: string; email?: string }>();
      if (owner) {
        after(() =>
          notifyPropertyDecision(
            { _id: property._id, name: property.name },
            owner,
            decision,
            notes,
          ).catch((error) =>
            console.error("Property decision notification failed:", error),
          ),
        );
      }

      return createSuccessResponse(
        { id, approvalStatus: property.approvalStatus },
        decision === "approved" ? "Property approved" : "Property rejected",
      );
    } catch (error) {
      return handleApiError(error);
    }
  },
);
