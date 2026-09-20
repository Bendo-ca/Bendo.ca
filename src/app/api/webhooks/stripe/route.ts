/**
 * Bendo.ca - Stripe Webhook Handler
 * Processes asynchronous events from Stripe (payment_intent.succeeded, etc.)
 */

export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { mysqlQuery, mysqlExecute } from "@/lib/mysql";
import mongoose from "mongoose";
import crypto from "crypto";

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const signature = request.headers.get("stripe-signature");

    let event: any;

    if (process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && signature) {
      const Stripe = (await import("stripe")).default;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      try {
        event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET);
      } catch (err: any) {
        console.error("Stripe webhook signature verification failed:", err.message);
        return new NextResponse(`Webhook Error: ${err.message}`, { status: 400 });
      }
    } else {
      // Direct JSON parsing if webhook secret is not configured or in test mode
      try {
        event = JSON.parse(body);
      } catch {
        return new NextResponse("Invalid payload", { status: 400 });
      }
    }

    // Handle payment succeeded
    if (event.type === "payment_intent.succeeded") {
      const paymentIntent = event.data.object;
      const invoiceId = paymentIntent.metadata?.invoiceId;
      const amount = (paymentIntent.amount_received || paymentIntent.amount || 0) / 100;
      const transactionId = paymentIntent.id;

      if (invoiceId) {
        console.log(`[STRIPE WEBHOOK] Payment succeeded for invoice ${invoiceId}: ${amount} CAD`);

        if (mongoose.connection.readyState !== 1) {
          // 1. Fetch invoice
          const invoiceRows = await mysqlQuery<any[]>(
            `SELECT i.*, p.name as propertyName, u.unitNumber, usr.email as tenantEmail, usr.firstName as tenantFirstName
             FROM invoices i
             LEFT JOIN properties p ON i.propertyId = p.id
             LEFT JOIN units u ON i.unitId = u.id
             LEFT JOIN users usr ON i.tenantId = usr.id
             WHERE i.id = ? LIMIT 1`,
            [invoiceId]
          );

          if (invoiceRows.length) {
            const invoice = invoiceRows[0];
            const paymentId = `pay_${crypto.randomUUID().replace(/-/g, "").substring(0, 16)}`;
            const now = new Date();

            // Record payment
            await mysqlExecute(
              `INSERT INTO payments (
                id, invoiceId, tenantId, amount, paymentMethod, status, transactionId, createdAt, updatedAt
              ) VALUES (?, ?, ?, ?, 'STRIPE', 'COMPLETED', ?, ?, ?)`,
              [paymentId, invoiceId, invoice.tenantId, amount, transactionId, now, now]
            );

            // Settle invoice
            await mysqlExecute(
              `UPDATE invoices SET
                status = 'PAID',
                amountPaid = ?,
                balanceRemaining = 0.00,
                updatedAt = NOW()
              WHERE id = ?`,
              [amount, invoiceId]
            );

            // Activate lease if attached
            if (invoice.leaseId) {
              await mysqlExecute(
                "UPDATE leases SET status = 'ACTIVE', updatedAt = NOW() WHERE id = ?",
                [invoice.leaseId]
              );
            }

            // Update unit to occupied
            if (invoice.unitId) {
              await mysqlExecute(
                "UPDATE units SET status = 'occupied', updatedAt = NOW() WHERE id = ?",
                [invoice.unitId]
              );
            }

            // Send confirmation email
            if (invoice.tenantEmail) {
              try {
                const { emailService } = await import("@/lib/email-service");
                await emailService.sendPaymentReceipt(invoice.tenantEmail, {
                  receiptNumber: `REC-${paymentId.substring(4, 12).toUpperCase()}`,
                  amount,
                  paymentDate: now.toISOString(),
                  paymentMethod: "Carte de crédit (Stripe)",
                  transactionId,
                  propertyName: invoice.propertyName || "Logement",
                  unitNumber: invoice.unitNumber || "1",
                  description: `Paiement du loyer - Facture #${invoice.invoiceNumber || invoiceId}`,
                  currency: "CAD",
                  billingPeriod: {
                    start: new Date().toISOString(),
                    end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
                  },
                });
              } catch (mailErr) {
                console.warn("Failed to dispatch payment receipt email from webhook:", mailErr);
              }
            }
          }
        } else {
          // MongoDB fallback
          const { handlePaymentSucceeded } = await import("@/lib/stripe");
          await handlePaymentSucceeded(paymentIntent);
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error: any) {
    console.error("Stripe webhook processing error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
