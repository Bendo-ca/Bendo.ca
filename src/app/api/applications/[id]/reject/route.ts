/**
 * Bendo - Application Reject API Route
 * Reject an application
 */

export const dynamic = "force-dynamic";

import { NextRequest, after } from "next/server";
import { Application, Lease, User } from "@/models";
import { UserRole, ApplicationStatus } from "@/types";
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
import { getLeaseDerivedStatusViolation } from "@/lib/tenants/status-guard";
import {
  notifyApplicantOfDecision,
  notifyOwnerOfFinalDecision,
} from "@/lib/services/approval-workflow.service";

// ============================================================================
// POST /api/applications/[id]/reject - Reject an application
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
      // See the approval endpoint: final application decisions are reserved
      // for the platform administrator, not property operations staff.
      if (!user.isAdmin) {
        return createErrorResponse(
          "Only a platform administrator can decline an application",
          403
        );
      }

      const { id } = await params;

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const { mysqlQuery } = await import("@/lib/mysql");
        await mysqlQuery(
          "UPDATE users SET tenantStatus = 'rejected', status = 'INACTIVE', updatedAt = NOW() WHERE id = ?",
          [id]
        );
        return createSuccessResponse(
          { application: { id, _id: id, status: "rejected" } },
          "Application rejected successfully"
        );
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid application ID", 400);
      }

      const { success, data: body } = await parseRequestBody(request);
      const notes = success ? body?.notes : undefined;

      let application: any;
      await withOptionalTransaction(async (session) => {
        application = await Application.findById(id).session(session ?? null);
        if (!application) throw Object.assign(new Error("Application not found"), { statusCode: 404 });

        const validStatuses = [
          ApplicationStatus.SUBMITTED,
          ApplicationStatus.UNDER_REVIEW,
        ];
        if (!validStatuses.includes(application.status)) {
          throw Object.assign(
            new Error("Application cannot be rejected in its current status"),
            { statusCode: 400 }
          );
        }

        const applicant = await User.findById(application.applicantId).session(
          session ?? null
        );
        if (!applicant) {
          throw Object.assign(new Error("Applicant not found"), { statusCode: 404 });
        }
        // Only guard the residency change when it will actually happen: an
        // existing tenant (status "active") applying elsewhere keeps their
        // residency untouched by a rejection, so their active lease must not
        // block rejecting the application itself.
        if (["application_submitted", "under_review", "approved"].includes(applicant.tenantStatus || "")) {
          const hasActiveLease = Boolean(
            await Lease.exists({
              tenantId: applicant._id,
              status: "active",
              deletedAt: null,
            }).session(session ?? null)
          );
          const violation = getLeaseDerivedStatusViolation(
            "terminated",
            hasActiveLease
          );
          if (violation) {
            throw Object.assign(new Error(violation), { statusCode: 409 });
          }
          applicant.$session(session ?? null);
          await applicant.rejectApplication(user.id, "Application rejected", notes);
        }

        application.$session(session ?? null);
        await application.reject(user.id, notes);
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
            notifyApplicantOfDecision(populatedApplicant ?? {}, summary, "rejected"),
            ownerUser
              ? notifyOwnerOfFinalDecision(ownerUser, summary, "rejected")
              : Promise.resolve(),
          ]);
        } catch (error) {
          console.error("Application rejection notifications failed:", error);
        }
      });

      return createSuccessResponse(
        { application },
        "Application rejected successfully"
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);
