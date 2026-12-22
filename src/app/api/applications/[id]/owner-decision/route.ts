/**
 * Bendo - Owner decision on a rental application
 *
 * POST { decision: "approved" | "rejected", notes? }
 *
 * The property owner decides first. Their approval is what allows an
 * administrator to give the final approval (see ../approve). An owner who
 * declines leaves the application waiting for the administrator to confirm the
 * refusal, which is the step that informs the applicant.
 */

export const dynamic = "force-dynamic";

import { NextRequest, after } from "next/server";
import { Types } from "mongoose";
import { Application, Property, User } from "@/models";
import { ApplicationStatus, ApprovalStatus } from "@/types";
import {
  AuthenticatedAccessUser,
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  isValidObjectId,
  parseRequestBody,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { notifyAdminsOfOwnerDecision } from "@/lib/services/approval-workflow.service";

export const POST = withPermissionAndDB([
  "application_processing",
  "screening_management",
])(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
  ) => {
    try {
      const { id } = await params;
      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid application ID", 400);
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
        typeof body?.notes === "string" ? body.notes.slice(0, 2000) : undefined;

      const application = await Application.findById(id);
      if (!application) return createErrorResponse("Application not found", 404);

      const property = await Property.findById(application.propertyId)
        .select("name ownerId managerId")
        .lean<{ _id: unknown; name: string; ownerId?: unknown; managerId?: unknown }>();
      if (!property) return createErrorResponse("Property not found", 404);

      const isOwner =
        String(property.ownerId) === user.id ||
        (property.managerId && String(property.managerId) === user.id);
      if (!isOwner) {
        return createErrorResponse(
          "Only the owner of this property can give the owner decision",
          403,
        );
      }

      if (
        ![ApplicationStatus.SUBMITTED, ApplicationStatus.UNDER_REVIEW].includes(
          application.status,
        )
      ) {
        return createErrorResponse(
          "This application has already been decided",
          409,
        );
      }
      if (
        application.ownerDecision?.status &&
        application.ownerDecision.status !== ApprovalStatus.PENDING
      ) {
        return createErrorResponse(
          "The owner decision has already been recorded",
          409,
        );
      }

      application.ownerDecision = {
        status:
          decision === "approved" ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED,
        decidedBy: new Types.ObjectId(user.id),
        decidedAt: new Date(),
        notes,
      };
      await application.save();

      const applicant = await User.findById(application.applicantId)
        .select("firstName lastName")
        .lean<{ firstName?: string; lastName?: string }>();
      after(() =>
        notifyAdminsOfOwnerDecision(
          {
            id,
            referenceNumber: application.referenceNumber,
            applicantName:
              `${applicant?.firstName ?? ""} ${applicant?.lastName ?? ""}`.trim() ||
              "The applicant",
            propertyLabel: property.name,
          },
          { firstName: user.firstName, lastName: user.lastName },
          decision,
          notes,
        ).catch((error) =>
          console.error("Owner decision notification failed:", error),
        ),
      );

      return createSuccessResponse(
        { id, ownerDecision: application.ownerDecision },
        decision === "approved"
          ? "Approved by the owner — waiting for the administrator's final decision"
          : "Declined by the owner — the administrator will confirm",
      );
    } catch (error) {
      return handleApiError(error);
    }
  },
);
