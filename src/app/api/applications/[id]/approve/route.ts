/**
 * Bendo - Application Approve API Route
 * Approve an application
 */

export const dynamic = "force-dynamic";

import { NextRequest, after } from "next/server";
import { Application, Property, User } from "@/models";
import { UserRole, ApplicationStatus, ApprovalStatus } from "@/types";
import {
  notifyApplicantOfDecision,
  notifyOwnerOfFinalDecision,
} from "@/lib/services/approval-workflow.service";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withPermissionAndDB,
  parseRequestBody,
  isValidObjectId,
} from "@/lib/api-utils";
import { withOptionalTransaction } from "@/lib/optional-transaction";
import { createDraftLeaseFromApplication } from "@/lib/services/rental-application.service";

// ============================================================================
// POST /api/applications/[id]/approve - Approve an application
// ============================================================================

export const POST = withPermissionAndDB([
  "application_processing",
  "screening_management",
])(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      // The platform administrator owns the final acceptance decision. A
      // manager can still prepare and operate a property, but cannot bypass
      // the independent review authority through this endpoint.
      if (!user.isAdmin) {
        return createErrorResponse(
          "Only a platform administrator can approve an application",
          403
        );
      }

      const { id } = await params;

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const { mysqlQuery } = await import("@/lib/mysql");
        await mysqlQuery(
          "UPDATE users SET tenantStatus = 'approved', status = 'ACTIVE', isActive = 1, updatedAt = NOW() WHERE id = ?",
          [id]
        );
        return createSuccessResponse(
          { application: { id, _id: id, status: "approved" }, lease: null },
          "Application approved successfully"
        );
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid application ID", 400);
      }

      const { success, data: body } = await parseRequestBody(request);
      const notes = success ? body?.notes : undefined;

      let application: any;
      let draftLease: any = null;
      let leaseWarning: string | null = null;

      await withOptionalTransaction(async (session) => {
        application = await Application.findById(id).session(session ?? null);
        if (!application) throw Object.assign(new Error("Application not found"), { statusCode: 404 });

        const validStatuses = [
          ApplicationStatus.SUBMITTED,
          ApplicationStatus.UNDER_REVIEW,
        ];
        if (!validStatuses.includes(application.status)) {
          throw Object.assign(
            new Error("Application cannot be approved in its current status"),
            { statusCode: 400 }
          );
        }

        // The property owner decides first. An administrator who owns the
        // property needs no separate owner step.
        const property = await Property.findById(application.propertyId)
          .select("ownerId")
          .session(session ?? null)
          .lean<{ ownerId?: unknown }>();
        const owner = property?.ownerId
          ? await User.findById(property.ownerId)
              .select("role isActive")
              .session(session ?? null)
              .lean<{ role?: string; isActive?: boolean }>()
          : null;
        const ownerMustApproveFirst =
          Boolean(owner) && owner!.role !== UserRole.ADMIN && owner!.isActive !== false;
        if (
          ownerMustApproveFirst &&
          application.ownerDecision?.status !== ApprovalStatus.APPROVED
        ) {
          throw Object.assign(
            new Error(
              application.ownerDecision?.status === ApprovalStatus.REJECTED
                ? "The property owner declined this application. Decline it to inform the applicant"
                : "The property owner must approve this application first"
            ),
            { statusCode: 409 }
          );
        }

        const applicant = await User.findById(application.applicantId).session(
          session ?? null
        );
        if (!applicant) {
          throw Object.assign(new Error("Applicant not found"), { statusCode: 404 });
        }
        if (["application_submitted", "under_review"].includes(applicant.tenantStatus || "")) {
          applicant.$session(session ?? null);
          await applicant.approveApplication(user.id, "Application approved", notes);
        }

        application.$session(session ?? null);
        await application.approve(user.id, notes);

        // An application that came through the public checkout carries the unit
        // and the terms the applicant asked for, so the lease it implies can be
        // drafted here rather than re-keyed by hand. Never fatal: the approval
        // is the reviewer's decision and has already been made, so a unit taken
        // in the meantime comes back as a warning beside a successful approval.
        const outcome = await createDraftLeaseFromApplication(
          application,
          session
        );
        draftLease = outcome.lease;
        leaseWarning = outcome.warning;
      });

      await application.populate([
        { path: "propertyId", select: "name address ownerId" },
        { path: "applicantId", select: "firstName lastName email" },
      ]);

      // Tell the applicant and the owner. After the response, never fatal.
      const populatedApplicant: any = application.applicantId;
      const populatedProperty: any = application.propertyId;
      after(async () => {
        try {
          const summary = {
            id: String(application._id),
            referenceNumber: application.referenceNumber,
            applicantName:
              `${populatedApplicant?.firstName ?? ""} ${populatedApplicant?.lastName ?? ""}`.trim() ||
              "The applicant",
            propertyLabel: populatedProperty?.name ?? "the property",
          };
          const ownerUser = populatedProperty?.ownerId
            ? await User.findById(populatedProperty.ownerId)
                .select("_id firstName lastName email")
                .lean<any>()
            : null;
          await Promise.all([
            notifyApplicantOfDecision(populatedApplicant ?? {}, summary, "approved"),
            ownerUser
              ? notifyOwnerOfFinalDecision(ownerUser, summary, "approved")
              : Promise.resolve(),
          ]);
        } catch (error) {
          console.error("Application approval notifications failed:", error);
        }
      });

      return createSuccessResponse(
        { application, lease: draftLease, leaseWarning },
        leaseWarning
          ? `Application approved — ${leaseWarning}`
          : draftLease
            ? "Application approved and a draft lease was created"
            : "Application approved successfully"
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);
