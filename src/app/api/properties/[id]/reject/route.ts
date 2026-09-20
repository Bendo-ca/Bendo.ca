/**
 * PropertyPro - Admin Property Rejection API Route
 * Rejects a property listing submitted by a landlord with a reason
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Property, Notification } from "@/models";
import { UserRole, PropertyApprovalStatus, PropertyStatus } from "@/types";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withAccessAndDB,
  parseRequestBody,
  isValidObjectId,
} from "@/lib/api-utils";
import mongoose from "mongoose";
import { v4 as uuidv4 } from "uuid";

// ============================================================================
// POST /api/properties/[id]/reject - Reject property
// ============================================================================

export const POST = withAccessAndDB({
  roles: [UserRole.ADMIN],
})(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (!id) {
        return createErrorResponse("Identifiant de propriété manquant", 400);
      }

      const { success, data: body } = await parseRequestBody(request);
      const reason = (success && body?.reason?.trim()) 
        ? String(body.reason).trim() 
        : "La propriété ne répond pas aux critères de conformité de la plateforme.";

      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const { mysqlQuery, mysqlExecute } = await import("@/lib/mysql");

        const rows = await mysqlQuery<any[]>(
          "SELECT * FROM properties WHERE id = ? LIMIT 1",
          [id]
        );
        const property = rows?.[0];
        if (!property) {
          return createErrorResponse("Propriété introuvable", 404);
        }

        let details: any = {};
        try {
          details = JSON.parse(property.detailsJson || "{}");
        } catch {}
        details.approvalStatus = PropertyApprovalStatus.REJECTED;
        details.rejectionReason = reason;
        details.status = PropertyStatus.UNAVAILABLE;

        await mysqlExecute(
          `UPDATE properties 
           SET approvalStatus = 'REJECTED', 
               rejectionReason = ?, 
               status = 'unavailable', 
               detailsJson = ?, 
               updatedAt = NOW(3) 
           WHERE id = ?`,
          [reason, JSON.stringify(details), id]
        );

        // Notify landlord
        const ownerId = property.ownerId || details.ownerId;
        if (ownerId) {
          try {
            await mysqlQuery(
              "INSERT INTO notifications (id, userId, title, message, isRead, createdAt) VALUES (?, ?, ?, ?, 0, NOW(3))",
              [
                `notif_${uuidv4().substring(0, 12)}`,
                ownerId,
                "❌ Propriété non validée",
                `Votre propriété "${property.name}" n'a pas été validée par l'administration. Motif : ${reason}`,
              ]
            );

            // Send transactional email
            const ownerRows = await mysqlQuery<any[]>("SELECT email, firstName, lastName, name FROM users WHERE id = ? LIMIT 1", [ownerId]);
            const ownerUser = ownerRows?.[0];
            if (ownerUser?.email) {
              const { emailService } = await import("@/lib/email-service");
              const ownerName = ownerUser.firstName ? `${ownerUser.firstName} ${ownerUser.lastName || ''}`.trim() : (ownerUser.name || 'Propriétaire');
              await emailService.sendPropertyRejectedEmail(ownerUser.email, ownerName, property.name, reason).catch(err => {
                console.warn("Failed to send property rejection email:", err);
              });
            }
          } catch (notifErr) {
            console.warn("Failed to notify property owner:", notifErr);
          }
        }

        return createSuccessResponse(
          {
            id,
            name: property.name,
            approvalStatus: PropertyApprovalStatus.REJECTED,
            rejectionReason: reason,
          },
          "La propriété a été refusée."
        );
      }

      // MongoDB fallback
      const property = await Property.findByIdAndUpdate(
        id,
        {
          approvalStatus: PropertyApprovalStatus.REJECTED,
          rejectionReason: reason,
          status: PropertyStatus.UNAVAILABLE,
          updatedAt: new Date(),
        },
        { new: true }
      );

      if (!property) {
        return createErrorResponse("Propriété introuvable", 404);
      }

      if (property.ownerId) {
        try {
          await Notification.create({
            userId: property.ownerId,
            title: "❌ Propriété non validée",
            message: `Votre propriété "${property.name}" n'a pas été validée par l'administration. Motif : ${reason}`,
            type: "property",
            isRead: false,
          });
        } catch (notifErr) {
          console.warn("Failed to create mongo notification:", notifErr);
        }
      }

      return createSuccessResponse(
        property,
        "La propriété a été refusée."
      );
    } catch (error) {
      return handleApiError(error, "Erreur lors du refus de la propriété");
    }
  }
);
