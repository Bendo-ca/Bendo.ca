/**
 * PropertyPro - Application Approve API Route
 * Approve an application
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Application, User } from "@/models";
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
      const { id } = await params;

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const { mysqlQuery, mysqlExecute } = await import("@/lib/mysql");
        const { success, data: body } = await parseRequestBody(request);
        const notes = (success && body?.notes) ? String(body.notes) : "Candidature approuvée par le propriétaire";

        // 1. Fetch application
        const appRows = await mysqlQuery<any[]>("SELECT * FROM applications WHERE id = ? LIMIT 1", [id]);
        let application: any = appRows?.[0];
        let applicantId = application?.applicantId || id;
        let propertyId = application?.propertyId;
        let unitId = application?.unitId;

        // Fallback to property and unit if needed
        if (!propertyId) {
          const propRows = await mysqlQuery<any[]>("SELECT id, ownerId FROM properties LIMIT 1");
          propertyId = propRows?.[0]?.id || "prop_default";
        }
        if (!unitId) {
          const unitRows = await mysqlQuery<any[]>("SELECT id, rentAmount, securityDeposit FROM units WHERE propertyId = ? LIMIT 1", [propertyId]);
          unitId = unitRows?.[0]?.id || "unit_default";
        }

        // Fetch pricing from unit
        const unitDetails = await mysqlQuery<any[]>("SELECT rentAmount, securityDeposit FROM units WHERE id = ? LIMIT 1", [unitId]);
        const rentAmount = Number(unitDetails?.[0]?.rentAmount || 1500);
        const securityDeposit = Number(unitDetails?.[0]?.securityDeposit || 1000);

        // Ensure unit exists in units table
        const unitCheck = await mysqlQuery<any[]>("SELECT id FROM units WHERE id = ? LIMIT 1", [unitId]);
        if (!unitCheck.length) {
          const propUnits = await mysqlQuery<any[]>("SELECT id, rentAmount, securityDeposit FROM units WHERE propertyId = ? LIMIT 1", [propertyId]);
          if (propUnits.length > 0) {
            unitId = propUnits[0].id;
          } else {
            await mysqlExecute(
              `INSERT INTO units (id, propertyId, unitNumber, rentAmount, securityDeposit, status, createdAt, updatedAt)
               VALUES (?, ?, '1', ?, ?, 'occupied', NOW(), NOW())`,
              [unitId, propertyId, rentAmount, securityDeposit]
            );
          }
        }

        const crypto = await import("crypto");

        // Ensure tenant record exists in `tenants` table (foreign key required for leases and invoices)
        let tenantRecordId = applicantId;
        const tenantRows = await mysqlQuery<any[]>("SELECT id FROM tenants WHERE userId = ? LIMIT 1", [applicantId]);
        if (tenantRows.length > 0) {
          tenantRecordId = tenantRows[0].id;
        } else {
          const tenantById = await mysqlQuery<any[]>("SELECT id FROM tenants WHERE id = ? LIMIT 1", [applicantId]);
          if (tenantById.length > 0) {
            tenantRecordId = tenantById[0].id;
          } else {
            tenantRecordId = crypto.randomUUID();
            await mysqlExecute(
              `INSERT INTO tenants (id, userId, unitId, createdAt, updatedAt) VALUES (?, ?, ?, NOW(), NOW())`,
              [tenantRecordId, applicantId, unitId]
            );
          }
        }

        // Calculate lease dates (12 months standard)
        const now = new Date();
        const moveInDate = application?.moveInDate ? new Date(application.moveInDate) : now;
        const startDate = isNaN(moveInDate.getTime()) ? now : moveInDate;
        const termMonths = Number(application?.leaseTermMonths || 12);
        const endDate = new Date(startDate.getTime() + termMonths * 30.5 * 24 * 3600 * 1000);

        const leaseId = crypto.randomUUID();
        const invoiceId = crypto.randomUUID();

        // 2. Create lease
        await mysqlExecute(
          `INSERT INTO leases (
            id, propertyId, unitId, tenantId, startDate, endDate, rentAmount, securityDeposit, status, terms, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'Bail standard Bendo.ca généré automatiquement suite à l\\'approbation de la candidature.', NOW(), NOW())`,
          [leaseId, propertyId, unitId, tenantRecordId, startDate, endDate, rentAmount, securityDeposit]
        );

        // 3. Create invoice for 1st month rent + deposit
        const totalAmount = rentAmount + securityDeposit;
        const description = `Premier mois de loyer (${rentAmount}$) et dépôt de garantie (${securityDeposit}$)`;
        await mysqlExecute(
          `INSERT INTO invoices (
            id, leaseId, tenantId, propertyId, unitId, amount, totalAmount, amountPaid, balanceRemaining, dueDate, status, description, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0.00, ?, ?, 'PENDING', ?, NOW(), NOW())`,
          [invoiceId, leaseId, tenantRecordId, propertyId, unitId, totalAmount, totalAmount, totalAmount, startDate, description]
        );

        // 4. Update application status
        if (application) {
          await mysqlExecute(
            "UPDATE applications SET status = 'approved', reviewNotes = ?, updatedAt = NOW() WHERE id = ?",
            [notes, id]
          );
        }

        // 5. Update tenant user
        await mysqlExecute(
          "UPDATE users SET tenantStatus = 'approved', status = 'ACTIVE', isActive = 1, updatedAt = NOW() WHERE id = ?",
          [applicantId]
        );

        // 6. Notify tenant of approval via in-app notification and email
        try {
          const { emailService } = await import("@/lib/email-service");
          const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
          const applicantRows = await mysqlQuery<any[]>("SELECT email, firstName, lastName FROM users WHERE id = ? LIMIT 1", [applicantId]);
          const applicantUser = applicantRows?.[0];
          const tenantEmail = applicantUser?.email || application?.applicantEmail;
          const tenantName = `${applicantUser?.firstName || application?.applicantName?.split(" ")[0] || "Locataire"}`;

          // In-app notification
          await mysqlExecute(
            "INSERT INTO notifications (id, userId, title, message, isRead, createdAt) VALUES (?, ?, ?, ?, 0, NOW(3))",
            [
              crypto.randomUUID(),
              applicantId,
              "🎉 Félicitations ! Votre candidature a été acceptée !",
              `Votre candidature pour le logement a été approuvée par le propriétaire. Votre bail a été généré et votre facture de premier loyer/dépôt (${totalAmount}$) est prête pour le paiement.`,
            ]
          );

          // Email notification
          if (tenantEmail) {
            await emailService.sendNotification(
              tenantEmail,
              tenantName,
              "Félicitations ! Votre candidature est approuvée — Bendo.ca",
              `Nous avons le plaisir de vous annoncer que votre candidature a été approuvée par le propriétaire !\n\nVotre bail officiel a été rédigé et votre première facture de loyer et dépôt de garantie (${totalAmount} $) est prête.\n\nVeuillez procéder au règlement en ligne pour activer immédiatement votre bail et finaliser votre emménagement.`,
              {
                text: "Voir ma facture et payer mon loyer",
                url: `${appUrl}/dashboard/payments/pay-rent`,
              }
            ).catch((e) => console.warn("Failed to dispatch tenant approval email:", e));
          }
        } catch (emailErr) {
          console.warn("Error notifying tenant of approval:", emailErr);
        }

        return createSuccessResponse(
          {
            application: { id, _id: id, status: "approved" },
            lease: { id: leaseId, _id: leaseId, rentAmount, securityDeposit, status: "PENDING" },
            invoice: { id: invoiceId, _id: invoiceId, amount: totalAmount, status: "PENDING", description },
          },
          "Candidature approuvée avec succès. Le bail et la facture du premier mois/dépôt ont été générés."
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
        { path: "propertyId", select: "name address" },
        { path: "applicantId", select: "firstName lastName email" },
      ]);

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
