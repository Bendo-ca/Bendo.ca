/**
 * PropertyPro - Lease Signing API Route
 * Handle lease signing process with e-signature support
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Lease } from "@/models";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withAccessAndDB,
  parseRequestBody,
  isValidObjectId,
} from "@/lib/api-utils";
import {
  LEASE_PATCH_ACCESS,
  canManageLeases,
  isLeaseTenantUser,
} from "@/lib/lease-access";
import { leaseLifecycleDAL } from "@/lib/dal";
import { extractIpAddress } from "@/lib/session-tracker";
import { isLeaseSignableStatus } from "@/lib/leases/lifecycle-algorithms";

// ============================================================================
// POST /api/leases/[id]/sign - Sign a lease
// ============================================================================

export const POST = withAccessAndDB(LEASE_PATCH_ACCESS)(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;
      const { success, data: body } = await parseRequestBody(request);
      const signatureData = success ? body : {};

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const { mysqlQuery, mysqlExecute } = await import("@/lib/mysql");
        const leases = await mysqlQuery<any[]>(
          `SELECT l.*, p.name as propertyName, u.unitNumber,
                  t.userId as tenantUserId, usr.firstName as tenantFirstName, usr.lastName as tenantLastName, usr.email as tenantEmail
           FROM leases l
           LEFT JOIN properties p ON l.propertyId = p.id
           LEFT JOIN units u ON l.unitId = u.id
           LEFT JOIN tenants t ON l.tenantId = t.id
           LEFT JOIN users usr ON (l.tenantId = usr.id OR t.userId = usr.id)
           WHERE l.id = ? LIMIT 1`,
          [id]
        );
        if (!leases.length) {
          return createErrorResponse("Lease not found", 404);
        }
        const lease = leases[0];
        const signature =
          signatureData.signature ??
          signatureData.signatureData ??
          "Signature électronique Certifiée";

        // 1. Activate Lease
        await mysqlExecute(
          "UPDATE leases SET status = 'ACTIVE', updatedAt = NOW() WHERE id = ?",
          [id]
        );
        if (lease.unitId) {
          await mysqlExecute(
            "UPDATE units SET status = 'OCCUPIED', updatedAt = NOW() WHERE id = ?",
            [lease.unitId]
          );
        }
        const tenantUserId = lease.tenantUserId || user.id;
        if (tenantUserId) {
          await mysqlExecute(
            "UPDATE users SET tenantStatus = 'active', status = 'ACTIVE', isActive = 1, updatedAt = NOW() WHERE id = ?",
            [tenantUserId]
          );
        }

        // 2. Generate signed lease document entry in documents table
        const crypto = await import("crypto");
        const docId = `doc_${crypto.randomUUID().replace(/-/g, "").substring(0, 16)}`;
        const docName = `Contrat_de_bail_${(lease.propertyName || "Bendo").replace(/\s+/g, "_")}_${id.substring(0, 8)}.pdf`;
        await mysqlExecute(
          `INSERT INTO documents (
            id, name, fileUrl, fileType, fileSize, uploadedBy, propertyId, leaseId, createdAt, updatedAt
          ) VALUES (?, ?, ?, 'application/pdf', 102400, ?, ?, ?, NOW(), NOW())`,
          [
            docId,
            docName,
            `/api/leases/${id}/agreement`,
            tenantUserId,
            lease.propertyId,
            id,
          ]
        );

        // 3. Dispatch In-App Notifications
        await mysqlExecute(
          "INSERT INTO notifications (id, userId, title, message, isRead, createdAt) VALUES (?, ?, ?, ?, 0, NOW(3))",
          [
            crypto.randomUUID(),
            tenantUserId,
            "✍️ Bail officiel signé et actif !",
            `Félicitations ! Votre contrat de bail pour le logement ${lease.unitNumber || ""} à ${lease.propertyName || "la propriété"} a été signé électroniquement. Vos services locatifs et de maintenance sont désormais ouverts.`,
          ]
        );

        // 4. Send Confirmation Email
        try {
          const { emailService } = await import("@/lib/email-service");
          if (lease.tenantEmail) {
            emailService.sendNotification(
              lease.tenantEmail,
              lease.tenantFirstName || "Locataire",
              "Votre bail a été signé avec succès — Bendo.ca",
              `Nous vous confirmons que votre contrat de bail pour la propriété ${lease.propertyName || ""} a été signé avec succès.\n\nVous pouvez consulter et télécharger votre contrat officiel à tout moment dans votre espace Bendo.ca.`,
              {
                text: "Consulter mon bail officiel",
                url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/leases/${id}/agreement`,
              }
            ).catch((e) => console.warn("Email dispatch error on sign:", e));
          }
        } catch (mailErr) {
          console.warn("Mail service unavailable:", mailErr);
        }

        return createSuccessResponse(
          {
            id,
            status: "ACTIVE",
            signedDate: new Date().toISOString(),
            signature,
            documentUrl: `/api/leases/${id}/agreement`,
          },
          "Lease signed successfully"
        );
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid lease ID", 400);
      }

      // Find the lease
      const lease = (await Lease.findOne({ _id: id, deletedAt: null })
        .populate("tenantId")
        .populate("propertyId", "name address")) as any;

      if (!lease) {
        return createErrorResponse("Lease not found", 404);
      }

      // Check permissions
      const canSign = canManageLeases(user) || isLeaseTenantUser(user, lease);

      if (!canSign) {
        return createErrorResponse("Access denied", 403);
      }

      // Check if lease can be signed
      if (!isLeaseSignableStatus(lease.status)) {
        return createErrorResponse(
          "Lease cannot be signed in its current status",
          400
        );
      }

      // Validate signature data
      const signature = signatureData.signature ?? signatureData.signatureData;
      if (!signature) {
        return createErrorResponse("Digital signature is required", 400);
      }

      // The server/proxy is the trustworthy source of the client address; the
      // signing form must not ask users to type or spoof it.
      const ipAddress = extractIpAddress(request.headers) ?? "unknown";

      const lifecycle = await leaseLifecycleDAL.signLease(id, {
        actorId: user.id,
        signature,
        ipAddress,
      });
      const signedLease = lifecycle.lease;

      // Populate the response
      await signedLease.populate([
        {
          path: "tenantId",
          select: "firstName lastName email",
        },
        { path: "propertyId", select: "name address type" },
      ]);

      return createSuccessResponse(
        {
          lease: signedLease,
          lifecycle: {
            transactional: lifecycle.transactional,
            fallbackUsed: lifecycle.fallbackUsed,
            invoiceGeneration: lifecycle.invoiceGeneration,
            warnings: lifecycle.warnings,
          },
        },
        "Lease signed successfully"
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// GET /api/leases/[id]/sign - Get lease signing status and requirements
// ============================================================================

export const GET = withAccessAndDB(LEASE_PATCH_ACCESS)(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid lease ID", 400);
      }

      // Find the lease
      const lease = (await Lease.findOne({ _id: id, deletedAt: null })
        .populate("tenantId")
        .populate("propertyId", "name address")) as any;

      if (!lease) {
        return createErrorResponse("Lease not found", 404);
      }

      // Check permissions
      const canView = canManageLeases(user) || isLeaseTenantUser(user, lease);

      if (!canView) {
        return createErrorResponse("Access denied", 403);
      }

      // Prepare signing information
      const signingInfo = {
        leaseId: lease._id,
        status: lease.status,
        canSign: isLeaseSignableStatus(lease.status),
        isSigned: !!lease.signedDate,
        signedDate: lease.signedDate,
        signedBy: lease.signedBy,
        requirements: {
          digitalSignature: true,
          ipAddressTracking: true,
          tenantConsent: true,
        },
        tenant: {
          name: `${lease.tenantId.firstName} ${lease.tenantId.lastName}`,
          email: lease.tenantId.email,
        },
        property: {
          name: lease.propertyId.name,
          address: lease.propertyId.address,
        },
        terms: {
          startDate: lease.startDate,
          endDate: lease.endDate,
          monthlyRent: lease.terms.rentAmount,
          securityDeposit: lease.terms.securityDeposit,
        },
      };

      return createSuccessResponse({ signingInfo });
    } catch (error) {
      return handleApiError(error);
    }
  }
);
