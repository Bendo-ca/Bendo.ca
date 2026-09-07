/**
 * PropertyPro - Direct Invoice Payment API Route
 * Settles an invoice directly (card simulation, Interac, transfer), updates lease to ACTIVE, and notifies landlord and tenant.
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { mysqlQuery, mysqlExecute } from "@/lib/mysql";
import { createSuccessResponse, createErrorResponse, handleApiError, parseRequestBody } from "@/lib/api-utils";
import crypto from "crypto";
import { emailService } from "@/lib/email-service";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return createErrorResponse("Authentication required", 401);
    }

    const { id: invoiceId } = await params;
    const { data: body } = await parseRequestBody(request);

    const mongoose = (await import("mongoose")).default;
    if (mongoose.connection.readyState !== 1) {
      // 1. Fetch invoice
      const invoiceRows = await mysqlQuery<any[]>(
        `SELECT i.*, p.name as propertyName, p.ownerId as propertyOwnerId, u.unitNumber,
                t.userId as tenantUserId, usr.email as tenantEmail, usr.firstName as tenantFirstName, usr.lastName as tenantLastName
         FROM invoices i
         LEFT JOIN properties p ON i.propertyId = p.id
         LEFT JOIN units u ON i.unitId = u.id
         LEFT JOIN tenants t ON i.tenantId = t.id
         LEFT JOIN users usr ON (i.tenantId = usr.id OR t.userId = usr.id)
         WHERE i.id = ? LIMIT 1`,
        [invoiceId]
      );

      if (!invoiceRows.length) {
        return createErrorResponse("Invoice not found", 404);
      }

      const invoice = invoiceRows[0];

      if ((invoice.status || "").toUpperCase() === "PAID") {
        return createErrorResponse("This invoice is already paid", 400);
      }

      const totalAmount = Number(invoice.totalAmount || invoice.amount || 0);
      const paymentAmount = Number(body?.amount) > 0 ? Number(body.amount) : totalAmount;
      const paymentMethod = body?.paymentMethod || "CREDIT_CARD";
      const paymentId = `pay_${crypto.randomUUID().replace(/-/g, "").substring(0, 16)}`;
      const transactionId = `TXN-${crypto.randomUUID().replace(/-/g, "").substring(0, 12).toUpperCase()}`;
      const now = new Date();

      // 2. Record Payment in payments table
      await mysqlExecute(
        `INSERT INTO payments (
          id, invoiceId, tenantId, amount, paymentMethod, status, transactionId, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, 'COMPLETED', ?, ?, ?)`,
        [paymentId, invoiceId, invoice.tenantId || session.user.id, paymentAmount, paymentMethod, transactionId, now, now]
      );

      // 3. Update Invoice status to PAID
      await mysqlExecute(
        `UPDATE invoices SET
          amountPaid = totalAmount,
          balanceRemaining = 0.00,
          status = 'PAID',
          updatedAt = NOW()
        WHERE id = ?`,
        [invoiceId]
      );

      // 4. Update associated Lease status to ACTIVE
      if (invoice.leaseId) {
        await mysqlExecute(
          `UPDATE leases SET status = 'ACTIVE', updatedAt = NOW() WHERE id = ?`,
          [invoice.leaseId]
        );
      }

      // 5. Update tenant user status to active
      const tenantUserId = invoice.tenantUserId || session.user.id;
      if (tenantUserId) {
        await mysqlExecute(
          `UPDATE users SET tenantStatus = 'active', status = 'ACTIVE', isActive = 1, updatedAt = NOW() WHERE id = ?`,
          [tenantUserId]
        );
      }

      // 6. In-App Notifications
      // For Tenant:
      await mysqlExecute(
        "INSERT INTO notifications (id, userId, title, message, isRead, createdAt) VALUES (?, ?, ?, ?, 0, NOW(3))",
        [
          crypto.randomUUID(),
          tenantUserId,
          "✅ Paiement confirmé — Bail actif !",
          `Votre paiement de ${paymentAmount} $ pour la facture ${invoice.id} a été traité avec succès. Votre bail est désormais officiel et actif !`,
        ]
      );

      // For Landlord (if property owner exists):
      if (invoice.propertyOwnerId) {
        await mysqlExecute(
          "INSERT INTO notifications (id, userId, title, message, isRead, createdAt) VALUES (?, ?, ?, ?, 0, NOW(3))",
          [
            crypto.randomUUID(),
            invoice.propertyOwnerId,
            "💰 Paiement de loyer / dépôt reçu !",
            `Le locataire a réglé la facture de ${paymentAmount} $ (${invoice.description || "Loyer et dépôt"}). Le bail du logement ${invoice.unitNumber || ""} est désormais actif.`,
          ]
        );
      }

      // 7. Email notifications
      const tenantEmail = invoice.tenantEmail || session.user.email;
      const tenantName = `${invoice.tenantFirstName || session.user.name || "Locataire"}`;

      if (tenantEmail) {
        emailService.sendNotification(
          tenantEmail,
          tenantName,
          "Confirmation de votre paiement — Bail activé !",
          `Nous confirmons la bonne réception de votre règlement de ${paymentAmount} $ (Réf : ${transactionId}).\n\nVotre bail pour le logement ${invoice.unitNumber || ""} à ${invoice.propertyName || "la propriété"} est maintenant pleinement actif.\n\nVous pouvez consulter votre reçu de paiement et vos documents dans votre tableau de bord.`,
          {
            text: "Accéder à mon espace locataire",
            url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/dashboard/leases`,
          }
        ).catch((err) => console.warn("Tenant payment email failed:", err));
      }

      return createSuccessResponse(
        {
          paymentId,
          transactionId,
          amountPaid: paymentAmount,
          status: "COMPLETED",
          invoiceStatus: "PAID",
          leaseStatus: "ACTIVE",
        },
        "Paiement effectué avec succès. Votre bail est maintenant actif !"
      );
    }

    return createErrorResponse("MongoDB payment handler not implemented here", 501);
  } catch (error) {
    return handleApiError(error);
  }
}
