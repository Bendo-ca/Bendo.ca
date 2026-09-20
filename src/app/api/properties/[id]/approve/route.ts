/**
 * PropertyPro - Admin Property Approval API Route
 * Approves a property listing submitted by a landlord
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
  isValidObjectId,
} from "@/lib/api-utils";
import mongoose from "mongoose";
import { v4 as uuidv4 } from "uuid";

// ============================================================================
// POST /api/properties/[id]/approve - Approve property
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
        details.approvalStatus = PropertyApprovalStatus.APPROVED;
        details.rejectionReason = null;
        details.status = PropertyStatus.AVAILABLE;

        await mysqlExecute(
          `UPDATE properties 
           SET approvalStatus = 'APPROVED', 
               status = 'AVAILABLE', 
               rejectionReason = NULL, 
               detailsJson = ?, 
               updatedAt = NOW(3) 
           WHERE id = ?`,
          [JSON.stringify(details), id]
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
                "✅ Propriété approuvée !",
                `Félicitations ! Votre propriété "${property.name}" a été validée par l'administration et est désormais visible publiquement sur Bendo.ca.`,
              ]
            );

            // Send transactional email
            const ownerRows = await mysqlQuery<any[]>("SELECT email, firstName, lastName, name FROM users WHERE id = ? LIMIT 1", [ownerId]);
            const ownerUser = ownerRows?.[0];
            if (ownerUser?.email) {
              const { emailService } = await import("@/lib/email-service");
              const ownerName = ownerUser.firstName ? `${ownerUser.firstName} ${ownerUser.lastName || ''}`.trim() : (ownerUser.name || 'Propriétaire');
              await emailService.sendPropertyApprovedEmail(ownerUser.email, ownerName, property.name, id).catch(err => {
                console.warn("Failed to send property approval email:", err);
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
            approvalStatus: PropertyApprovalStatus.APPROVED,
            status: PropertyStatus.AVAILABLE,
          },
          "La propriété a été approuvée et publiée avec succès."
        );
      }

      // MongoDB fallback
      const property = await Property.findByIdAndUpdate(
        id,
        {
          approvalStatus: PropertyApprovalStatus.APPROVED,
          status: PropertyStatus.AVAILABLE,
          rejectionReason: null,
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
            title: "✅ Propriété approuvée !",
            message: `Félicitations ! Votre propriété "${property.name}" a été validée par l'administration et est désormais visible publiquement sur Bendo.ca.`,
            type: "property",
            isRead: false,
          });
        } catch (notifErr) {
          console.warn("Failed to create mongo notification:", notifErr);
        }
      }

      return createSuccessResponse(
        property,
        "La propriété a été approuvée et publiée avec succès."
      );
    } catch (error) {
      return handleApiError(error, "Erreur lors de l'approbation de la propriété");
    }
  }
);
