/**
 * PropertyPro - Application Reject API Route
 * Reject an application
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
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
      const { id } = await params;

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const { mysqlQuery } = await import("@/lib/mysql");
        const { success, data: body } = await parseRequestBody(request);
        const notes = success ? body?.notes : "Candidature non retenue par le propriétaire";
        await mysqlQuery(
          "UPDATE applications SET status = 'rejected', reviewNotes = ?, updatedAt = NOW() WHERE id = ?",
          [notes, id]
        );
        const appRows = await mysqlQuery<any[]>("SELECT applicantId FROM applications WHERE id = ?", [id]);
        if (appRows?.length) {
          const applicantId = appRows[0].applicantId;
          await mysqlQuery(
            "UPDATE users SET tenantStatus = 'rejected', updatedAt = NOW() WHERE id = ?",
            [applicantId]
          );

          try {
            const crypto = await import("crypto");
            const { emailService } = await import("@/lib/email-service");
            const applicantRows = await mysqlQuery<any[]>("SELECT email, firstName, lastName FROM users WHERE id = ? LIMIT 1", [applicantId]);
            const applicantUser = applicantRows?.[0];
            const tenantEmail = applicantUser?.email;
            const tenantName = applicantUser?.firstName || "Candidat";

            await mysqlQuery(
              "INSERT INTO notifications (id, userId, title, message, isRead, createdAt) VALUES (?, ?, ?, ?, 0, NOW(3))",
              [
                crypto.randomUUID(),
                applicantId,
                "Mise à jour de votre candidature",
                `Votre candidature pour le logement n'a pas été retenue par le propriétaire : ${notes}`,
              ]
            );

            if (tenantEmail) {
              await emailService.sendNotification(
                tenantEmail,
                tenantName,
                "Mise à jour concernant votre candidature — Bendo.ca",
                `Nous vous remercions de l'intérêt porté à nos logements. Le propriétaire a examiné votre dossier et nous vous informons que votre candidature n'a pas été retenue pour ce logement.\n\nMotif : ${notes}\n\nNous vous souhaitons une excellente continuation dans vos démarches.`,
              ).catch((e) => console.warn("Rejection email dispatch failed:", e));
            }
          } catch (notifErr) {
            console.warn("Rejection notification error:", notifErr);
          }
        }
        return createSuccessResponse(
          { application: { id, _id: id, status: "rejected" } },
          "Candidature refusée avec succès"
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
        { path: "propertyId", select: "name address" },
        { path: "applicantId", select: "firstName lastName email" },
      ]);

      return createSuccessResponse(
        { application },
        "Application rejected successfully"
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);
