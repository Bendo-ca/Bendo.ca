/**
 * Bendo.ca - Monthly Recurring Invoicing Cron Engine
 * Runs on the 1st of each month to generate rent invoices for all ACTIVE leases.
 * Dispatches notifications and emails with online Stripe payment links to tenants.
 *
 * Secured via Bearer token: CRON_SECRET or ?secret= query param.
 */

export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { mysqlQuery, mysqlExecute } from "@/lib/mysql";
import crypto from "crypto";
import { emailService } from "@/lib/email-service";

const CRON_SECRET = process.env.CRON_SECRET || "bendo_cron_secret_2026";

export async function GET(request: NextRequest) {
  return handleMonthlyInvoiceGeneration(request);
}

export async function POST(request: NextRequest) {
  return handleMonthlyInvoiceGeneration(request);
}

async function handleMonthlyInvoiceGeneration(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    const { searchParams } = new URL(request.url);
    const querySecret = searchParams.get("secret");

    const isAuthorized =
      (authHeader && authHeader === `Bearer ${CRON_SECRET}`) ||
      querySecret === CRON_SECRET ||
      process.env.NODE_ENV !== "production";

    if (!isAuthorized) {
      return NextResponse.json(
        { success: false, error: "Non autorisé. Jeton CRON invalide." },
        { status: 401 }
      );
    }

    const now = new Date();
    // Allow query overrides for testing or retroactive billing (e.g. ?year=2026&month=10)
    const targetYear = searchParams.get("year")
      ? parseInt(searchParams.get("year")!, 10)
      : now.getFullYear();
    const targetMonth = searchParams.get("month")
      ? parseInt(searchParams.get("month")!, 10)
      : now.getMonth() + 1; // 1-12

    const monthNamesFr = [
      "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
      "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"
    ];
    const monthName = monthNamesFr[targetMonth - 1] || "Mois en cours";

    // Due date is the 1st of target month
    const dueDateStr = `${targetYear}-${String(targetMonth).padStart(2, "0")}-01`;

    // Query all ACTIVE leases from MySQL
    const activeLeases = await mysqlQuery<any[]>(
      `SELECT l.*, 
              p.name as propertyName, p.ownerId as propertyOwnerId,
              u.unitNumber,
              t.userId as tenantUserId, usr.firstName as tenantFirstName, usr.lastName as tenantLastName, usr.email as tenantEmail
       FROM leases l
       LEFT JOIN properties p ON l.propertyId = p.id
       LEFT JOIN units u ON l.unitId = u.id
       LEFT JOIN tenants t ON l.tenantId = t.id
       LEFT JOIN users usr ON (l.tenantId = usr.id OR t.userId = usr.id)
       WHERE UPPER(l.status) = 'ACTIVE' AND l.startDate <= ? AND l.endDate >= ?`,
      [dueDateStr, dueDateStr]
    );

    const generatedInvoices: any[] = [];
    const skippedInvoices: any[] = [];
    const errors: any[] = [];

    for (const lease of activeLeases) {
      try {
        const leaseId = lease.id;
        const tenantRecordId = lease.tenantId;
        const tenantUserId = lease.tenantUserId || lease.tenantId;
        const amount = Number(lease.rentAmount || 0);

        if (amount <= 0) {
          skippedInvoices.push({
            leaseId,
            reason: "Montant de loyer nul ou invalide",
          });
          continue;
        }

        // Check if invoice already exists for this lease and target date
        const existingInvoices = await mysqlQuery<any[]>(
          `SELECT id, status FROM invoices 
           WHERE leaseId = ? AND DATE(dueDate) = ? 
           LIMIT 1`,
          [leaseId, dueDateStr]
        );

        if (existingInvoices.length > 0) {
          skippedInvoices.push({
            leaseId,
            invoiceId: existingInvoices[0].id,
            reason: `Facture déjà existante pour ${monthName} ${targetYear}`,
          });
          continue;
        }

        // Generate unique invoice ID
        const invoiceId = crypto.randomUUID();
        const invoiceNumber = `INV-${targetYear}${String(targetMonth).padStart(2, "0")}-${invoiceId.substring(0, 6).toUpperCase()}`;
        const description = `Loyer ${monthName} ${targetYear} - ${lease.propertyName || "Logement"} (Unité ${lease.unitNumber || "1"})`;

        // Insert new invoice into MySQL
        await mysqlExecute(
          `INSERT INTO invoices (
            id, leaseId, tenantId, propertyId, unitId, amount, totalAmount, amountPaid, balanceRemaining,
            dueDate, status, description, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'PENDING', ?, NOW(), NOW())`,
          [
            invoiceId,
            leaseId,
            tenantRecordId,
            lease.propertyId,
            lease.unitId,
            amount,
            amount,
            amount,
            dueDateStr,
            description,
          ]
        );

        // Notify tenant in-app
        if (tenantUserId) {
          await mysqlExecute(
            `INSERT INTO notifications (id, userId, title, message, isRead, createdAt)
             VALUES (?, ?, ?, ?, 0, NOW(3))`,
            [
              crypto.randomUUID(),
              tenantUserId,
              `Nouvelle facture de loyer : ${monthName} ${targetYear}`,
              `Votre facture de loyer pour ${monthName} ${targetYear} d'un montant de ${amount.toLocaleString("fr-CA")} $ CAD est disponible pour paiement.`,
            ]
          );
        }

        // Send email to tenant
        if (lease.tenantEmail) {
          try {
            const tenantFullName = `${lease.tenantFirstName || ""} ${lease.tenantLastName || ""}`.trim() || "Locataire";
            const appUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
            const paymentUrl = `${appUrl}/dashboard/tenant/payments`;

            await emailService.sendCustomEmail({
              to: lease.tenantEmail,
              subject: `Nouvelle facture de loyer - ${monthName} ${targetYear} (${amount.toLocaleString("fr-CA")} $ CAD)`,
              html: `
                <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; padding: 24px;">
                  <div style="text-align: center; margin-bottom: 24px;">
                    <h1 style="color: #0284c7; margin: 0;">Bendo.ca</h1>
                    <p style="color: #64748b; font-size: 13px; margin: 4px 0 0 0;">Gestion Immobilière Numérique</p>
                  </div>
                  <h2 style="color: #0f172a; font-size: 18px;">Bonjour ${tenantFullName},</h2>
                  <p>Votre facture de loyer pour <strong>${monthName} ${targetYear}</strong> vient d'être émise sur la plateforme Bendo.ca.</p>
                  
                  <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 20px 0;">
                    <div style="margin-bottom: 8px;"><strong>Facture N° :</strong> ${invoiceNumber}</div>
                    <div style="margin-bottom: 8px;"><strong>Logement :</strong> ${lease.propertyName || "Logement"} (Unité ${lease.unitNumber || "1"})</div>
                    <div style="margin-bottom: 8px;"><strong>Montant exigible :</strong> <span style="font-size: 18px; color: #0284c7; font-weight: bold;">${amount.toLocaleString("fr-CA")} $ CAD</span></div>
                    <div><strong>Date d'échéance :</strong> ${dueDateStr}</div>
                  </div>

                  <p>Vous pouvez régler cette facture en toute sécurité par carte de crédit ou débit directement depuis votre espace locataire.</p>

                  <div style="text-align: center; margin: 30px 0;">
                    <a href="${paymentUrl}" style="background: #0284c7; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
                      Payer mon loyer en ligne
                    </a>
                  </div>

                  <p style="font-size: 12px; color: #64748b; margin-top: 24px; text-align: center;">
                    Ce message a été généré automatiquement par Bendo.ca. Pour toute assistance, contactez votre gestionnaire ou écrivez à support@bendo.ca.
                  </p>
                </div>
              `,
            });
          } catch (emailErr) {
            console.warn(`Could not dispatch invoice email to ${lease.tenantEmail}:`, emailErr);
          }
        }

        generatedInvoices.push({
          invoiceId,
          invoiceNumber,
          leaseId,
          tenantName: `${lease.tenantFirstName || ""} ${lease.tenantLastName || ""}`.trim(),
          tenantEmail: lease.tenantEmail,
          amount,
          dueDate: dueDateStr,
        });
      } catch (itemErr: any) {
        errors.push({
          leaseId: lease.id,
          error: itemErr.message || "Erreur lors de la génération de la facture",
        });
      }
    }

    return NextResponse.json({
      success: true,
      timestamp: now.toISOString(),
      targetPeriod: `${targetYear}-${String(targetMonth).padStart(2, "0")}`,
      activeLeasesFound: activeLeases.length,
      invoicesGeneratedCount: generatedInvoices.length,
      invoicesSkippedCount: skippedInvoices.length,
      errorsCount: errors.length,
      generatedInvoices,
      skippedInvoices,
      errors,
    });
  } catch (error: any) {
    console.error("Monthly invoice generation cron error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Erreur interne lors de l'exécution du cron",
      },
      { status: 500 }
    );
  }
}
