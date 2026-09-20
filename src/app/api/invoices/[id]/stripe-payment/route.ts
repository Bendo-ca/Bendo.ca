/**
 * PropertyPro - Invoice Stripe Payment API
 * Handle Stripe payment processing for specific invoices
 */

import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Invoice, Payment, User, ensurePaymentIndexes } from "@/models";
import { PaymentStatus, PaymentMethod, PaymentType } from "@/types";
import { stripePaymentService } from "@/lib/services/stripe-payment.service";
import { handlePaymentSucceeded } from "@/lib/stripe";
import {
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
} from "@/lib/api-utils";
import { Types } from "mongoose";
import { resolveAccessProfile } from "@/lib/server-permissions";
import { financeDAL } from "@/lib/dal";
import { resolveTenantIdentityContext, isOwnedTenantId } from "@/lib/tenant-utils";
import { getPaymentCurrency } from "@/lib/services/payment-config.service";
import { toMinorUnits } from "@/lib/payments/amounts";
import {
  acquireInvoiceGatewayAttempt,
  canReuseInvoiceGatewayAttempt,
  failInvoiceGatewayAttempt,
} from "@/lib/payments/gateway-attempts";

// POST /api/invoices/[id]/stripe-payment - Create Stripe payment intent for invoice
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Get session
    const session = await auth();
    if (!session?.user) {
      return createErrorResponse("Authentication required", 401);
    }

    const { id: invoiceId } = await params;
    const body = await request.json().catch(() => ({}));

    // MySQL Support
    if (mongoose.connection.readyState !== 1) {
      const { mysqlQuery } = await import("@/lib/mysql");
      const invoiceRows = await mysqlQuery<any[]>(
        "SELECT * FROM invoices WHERE id = ? LIMIT 1",
        [invoiceId]
      );
      if (!invoiceRows.length) {
        return createErrorResponse("Invoice not found", 404);
      }
      const invoice = invoiceRows[0];
      if ((invoice.status || "").toUpperCase() === "PAID") {
        return createErrorResponse("Invoice is already paid", 400);
      }

      const totalAmount = Number(invoice.balanceRemaining || invoice.totalAmount || invoice.amount || 0);
      const amountToPay = Number(body?.amount) > 0 ? Number(body.amount) : totalAmount;

      let clientSecret = "";
      let paymentIntentId = "";
      let isLive = false;

      if (process.env.STRIPE_SECRET_KEY) {
        try {
          const Stripe = (await import("stripe")).default;
          const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
          const intent = await stripe.paymentIntents.create({
            amount: Math.round(amountToPay * 100),
            currency: "cad",
            metadata: {
              invoiceId,
              tenantId: invoice.tenantId || session.user.id,
              propertyId: invoice.propertyId || "",
            },
            description: `Loyer - Facture #${invoice.invoiceNumber || invoiceId} - Bendo.ca`,
            automatic_payment_methods: { enabled: true },
          });
          clientSecret = intent.client_secret || "";
          paymentIntentId = intent.id;
          isLive = true;
        } catch (stripeErr: any) {
          console.error("Stripe live intent error:", stripeErr.message);
          return createErrorResponse(stripeErr.message || "Stripe gateway error", 500);
        }
      } else {
        const crypto = await import("crypto");
        paymentIntentId = `pi_mock_${crypto.randomUUID().replace(/-/g, "").substring(0, 16)}`;
        clientSecret = `${paymentIntentId}_secret_${crypto.randomUUID().replace(/-/g, "").substring(0, 12)}`;
      }

      return createSuccessResponse({
        paymentIntent: {
          id: paymentIntentId,
          clientSecret,
          amount: amountToPay,
          currency: "cad",
          status: isLive ? "requires_payment_method" : "succeeded",
          isLive,
        },
        invoiceId,
      });
    }

    // Connect to database
    await connectDB();
    await ensurePaymentIndexes();

    const accessProfile = await resolveAccessProfile(session.user.role);
    const userId = session.user.id;

    if (!Types.ObjectId.isValid(invoiceId)) {
      return createErrorResponse("Invalid invoice ID", 400);
    }

    const invoice = await Invoice.findById(invoiceId);

    if (!invoice) {
      return createErrorResponse("Invoice not found", 404);
    }
    const invoiceTenantId = invoice.tenantId?.toString();
    if (!invoiceTenantId) {
      console.error("Invoice missing tenant reference:", { invoiceId });
      return createErrorResponse(
        "Invoice is missing tenant information. Please contact support.",
        422
      );
    }

    const invoicePropertyId = invoice.propertyId?.toString();
    if (!invoicePropertyId) {
      console.error("Invoice missing property reference:", { invoiceId });
      return createErrorResponse(
        "Invoice is missing property information. Please contact support.",
        422
      );
    }

    // Check permissions - tenant can only pay their own invoices
    if (accessProfile.isTenant) {
      const identity = await resolveTenantIdentityContext(userId);
      if (!isOwnedTenantId(invoiceTenantId, identity?.tenantIdentityIds, userId)) {
        return createErrorResponse("Access denied", 403);
      }
    }

    // Check if invoice can be paid
    if (invoice.status === "paid") {
      return createErrorResponse("Invoice is already paid", 400);
    }

    if (invoice.status === "cancelled") {
      return createErrorResponse("Cannot pay cancelled invoice", 400);
    }

    if (invoice.balanceRemaining <= 0) {
      return createErrorResponse("Invoice has no remaining balance", 400);
    }

    const { amount } = body;


    // Validate amount
    if (!amount || amount <= 0) {
      console.error("Invalid payment amount:", { amount, type: typeof amount });
      return createErrorResponse("Invalid payment amount", 400);
    }

    if (amount > invoice.balanceRemaining) {
      console.error("Payment amount exceeds balance:", {
        requestedAmount: amount,
        balanceRemaining: invoice.balanceRemaining,
      });
      return createErrorResponse(
        "Payment amount exceeds remaining balance",
        400
      );
    }

    // Get tenant information (bypass User query middleware so soft-deleted
    // tenants linked to historical invoices can still be paid)
    const tenant = await User.collection.findOne(
      { _id: new Types.ObjectId(invoiceTenantId) },
      {
        projection: {
          _id: 1,
          email: 1,
          firstName: 1,
          lastName: 1,
        },
      }
    );

    if (!tenant) {
      console.error("Tenant not found for invoice:", {
        invoiceId,
        tenantId: invoiceTenantId,
      });
      return createErrorResponse("Tenant not found", 404);
    }

    if (!tenant.email) {
      console.error("Tenant missing email for invoice:", {
        invoiceId,
        tenantId: invoiceTenantId,
      });
      return createErrorResponse("Tenant email not found", 422);
    }

    const tenantName =
      `${tenant.firstName || ""} ${tenant.lastName || ""}`.trim() || "Tenant";


    // Create or get Stripe customer
    let customer;
    try {
      customer = await stripePaymentService.createOrGetCustomer(
        tenant._id.toString(),
        tenant.email,
        tenantName
      );

    } catch (error) {
      console.error("Failed to create/get Stripe customer:", error);
      return createErrorResponse(
        "Failed to set up payment customer. Please try again.",
        500
      );
    }

    const currency = (await getPaymentCurrency()).toLowerCase();
    const attempt = await acquireInvoiceGatewayAttempt({
      invoiceId: invoice._id.toString(),
      balanceRemaining: invoice.balanceRemaining,
      provider: "stripe",
      flow: "intent",
      paymentData: {
        tenantId: invoiceTenantId,
        propertyId: invoicePropertyId,
        leaseId: invoice.leaseId,
        invoiceId: invoice._id,
        amount,
        paymentMethod: PaymentMethod.CREDIT_CARD,
        status: PaymentStatus.PENDING,
        type: PaymentType.INVOICE,
        dueDate: invoice.dueDate,
        description: `Online payment for invoice ${invoice.invoiceNumber}`,
        createdBy: userId,
      },
    });
    const payment = attempt.payment;
    let paymentIntent;

    if (!attempt.created) {
      if (
        !canReuseInvoiceGatewayAttempt(
          payment,
          "stripe",
          amount,
          "intent"
        ) ||
        !payment.stripePaymentIntentId
      ) {
        return createErrorResponse(
          "Another checkout is already active for this invoice balance. Complete it or wait for it to finish before starting a new one.",
          409
        );
      }

      try {
        paymentIntent = await stripePaymentService.getPaymentIntent(
          payment.stripePaymentIntentId
        );
      } catch (error) {
        return createErrorResponse(
          "The existing Stripe payment attempt could not be resumed. Please wait for gateway reconciliation.",
          409
        );
      }

      if (paymentIntent.status === "succeeded") {
        const stripe = await stripePaymentService.getClient();
        const rawIntent = await stripe.paymentIntents.retrieve(paymentIntent.id);
        await handlePaymentSucceeded(rawIntent);
        return createErrorResponse(
          "A previous payment was already captured and reconciled. Refresh the invoice before paying again.",
          409
        );
      }
      if (paymentIntent.status === "canceled") {
        await failInvoiceGatewayAttempt(
          payment._id.toString(),
          "Stripe payment intent was canceled"
        );
        return createErrorResponse(
          "The previous Stripe attempt was canceled. Please retry to start a new checkout.",
          409
        );
      }
    } else {
      try {
        paymentIntent = await stripePaymentService.createPaymentIntent(
          amount,
          customer.id,
          undefined,
          {
            paymentId: payment._id.toString(),
            invoiceId: invoice._id.toString(),
            invoiceNumber: invoice.invoiceNumber,
            tenantId: tenant._id.toString(),
            propertyId: invoicePropertyId,
            leaseId: invoice.leaseId?.toString() || "",
          },
          currency,
          `invoice-intent-${payment._id.toString()}`
        );
      } catch (error) {
        await failInvoiceGatewayAttempt(
          payment._id.toString(),
          "Stripe payment intent initialization failed"
        ).catch(() => undefined);
        console.error("Failed to create Stripe payment intent:", error);
        return createErrorResponse(
          "Failed to create payment. Please check your Stripe configuration.",
          500
        );
      }

      payment.stripePaymentIntentId = paymentIntent.id;
      payment.gatewayAttempt = {
        ...payment.gatewayAttempt!,
        currency,
        amountMinor: toMinorUnits(amount, currency),
      };
      await payment.save();
    }

    const clientSecret =
      "clientSecret" in paymentIntent ? paymentIntent.clientSecret : undefined;

    return createSuccessResponse(
      {
        paymentIntent: {
          id: paymentIntent.id,
          clientSecret,
          amount: paymentIntent.amount,
          currency: paymentIntent.currency,
          status: paymentIntent.status,
        },
        payment: {
          id: payment._id,
          amount: payment.amount,
          status: payment.status,
        },
        customer: {
          id: customer.id,
          email: customer.email,
          name: customer.name,
        },
      },
      "Payment intent created successfully",
      201
    );
  } catch (error) {
    console.error("Error in POST /api/invoices/[id]/stripe-payment:", error);
    return handleApiError(error);
  }
}

// PATCH /api/invoices/[id]/stripe-payment - Confirm Stripe payment
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Get session
    const session = await auth();
    if (!session?.user) {
      return createErrorResponse("Authentication required", 401);
    }

    const { id: invoiceId } = await params;
    const body = await request.json().catch(() => ({}));

    // MySQL Support
    if (mongoose.connection.readyState !== 1) {
      const { mysqlQuery, mysqlExecute } = await import("@/lib/mysql");
      const { paymentIntentId } = body;
      const crypto = await import("crypto");
      const now = new Date();

      const invoiceRows = await mysqlQuery<any[]>(
        `SELECT i.*, p.name as propertyName, u.unitNumber, usr.email as tenantEmail, usr.firstName as tenantFirstName
         FROM invoices i
         LEFT JOIN properties p ON i.propertyId = p.id
         LEFT JOIN units u ON i.unitId = u.id
         LEFT JOIN users usr ON i.tenantId = usr.id
         WHERE i.id = ? LIMIT 1`,
        [invoiceId]
      );
      if (!invoiceRows.length) return createErrorResponse("Invoice not found", 404);
      const invoice = invoiceRows[0];

      const paymentId = `pay_${crypto.randomUUID().replace(/-/g, "").substring(0, 16)}`;
      const amount = Number(invoice.balanceRemaining || invoice.totalAmount || invoice.amount || 0);

      // 1. Record payment
      await mysqlExecute(
        `INSERT INTO payments (
          id, invoiceId, tenantId, amount, paymentMethod, status, transactionId, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, 'STRIPE', 'COMPLETED', ?, ?, ?)`,
        [paymentId, invoiceId, invoice.tenantId, amount, paymentIntentId || `TXN-${paymentId}`, now, now]
      );

      // 2. Settle invoice
      await mysqlExecute(
        `UPDATE invoices SET
          status = 'PAID',
          amountPaid = ?,
          balanceRemaining = 0.00,
          updatedAt = NOW()
        WHERE id = ?`,
        [amount, invoiceId]
      );

      // 3. Activate lease
      if (invoice.leaseId) {
        await mysqlExecute(
          "UPDATE leases SET status = 'ACTIVE', updatedAt = NOW() WHERE id = ?",
          [invoice.leaseId]
        );
      }

      // 4. Update unit
      if (invoice.unitId) {
        await mysqlExecute(
          "UPDATE units SET status = 'occupied', updatedAt = NOW() WHERE id = ?",
          [invoice.unitId]
        );
      }

      // 5. Send receipt email
      if (invoice.tenantEmail) {
        try {
          const { emailService } = await import("@/lib/email-service");
          await emailService.sendPaymentReceipt(invoice.tenantEmail, {
            receiptNumber: `REC-${paymentId.substring(4, 12).toUpperCase()}`,
            amount,
            paymentDate: now.toISOString(),
            paymentMethod: "Carte de crédit (Stripe)",
            transactionId: paymentIntentId || paymentId,
            propertyName: invoice.propertyName || "Logement",
            unitNumber: invoice.unitNumber || "1",
            description: `Paiement du loyer - Facture #${invoice.invoiceNumber || invoiceId}`,
            currency: "CAD",
            billingPeriod: {
              start: new Date().toISOString(),
              end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            },
          });
        } catch (e) {
          console.warn("Receipt email warning:", e);
        }
      }

      return createSuccessResponse({
        success: true,
        message: "Paiement Stripe confirmé avec succès",
        paymentId,
        invoiceId,
        status: "PAID",
      });
    }

    // Connect to database
    await connectDB();

    const accessProfile = await resolveAccessProfile(session.user.role);
    const userId = session.user.id;

    if (!Types.ObjectId.isValid(invoiceId)) {
      return createErrorResponse("Invalid invoice ID", 400);
    }

    const invoice = await Invoice.findById(invoiceId);
    if (!invoice) {
      return createErrorResponse("Invoice not found", 404);
    }

    const invoiceTenantId = invoice.tenantId?.toString();
    if (!invoiceTenantId) {
      console.error("Invoice missing tenant reference:", { invoiceId });
      return createErrorResponse(
        "Invoice is missing tenant information. Please contact support.",
        422
      );
    }

    // Check permissions
    if (accessProfile.isTenant) {
      const identity = await resolveTenantIdentityContext(userId);
      if (!isOwnedTenantId(invoiceTenantId, identity?.tenantIdentityIds, userId)) {
        return createErrorResponse("Access denied", 403);
      }
    }

    const { paymentIntentId, paymentMethodId } = body;

    if (!paymentIntentId) {
      return createErrorResponse("Payment intent ID is required", 400);
    }

    // Find payment record
    const payment = await Payment.findOne({
      stripePaymentIntentId: paymentIntentId,
      invoiceId: invoice._id,
    });

    if (!payment) {
      return createErrorResponse("Payment record not found", 404);
    }

    // Confirm payment intent
    const confirmedPayment = await stripePaymentService.confirmPaymentIntent(
      paymentIntentId,
      paymentMethodId
    );

    if (confirmedPayment.status === "succeeded") {
      // Update payment record
      payment.status = PaymentStatus.PAID;
      payment.paidDate = new Date();
      // Amount returned by service helper is already normalized to dollars
      payment.amountPaid = confirmedPayment.amount;
      if (paymentMethodId) {
        payment.stripePaymentMethodId = paymentMethodId;
      }
      await payment.save();

      await financeDAL.allocatePayment({
        paymentId: String(payment._id),
        invoiceId: String(invoice._id),
        paymentAmount: confirmedPayment.amount,
      });
      const updatedInvoice = await Invoice.findById(invoice._id);
      if (!updatedInvoice) {
        throw new Error("Invoice not found after payment allocation");
      }

      return createSuccessResponse(
        {
          payment: {
            id: payment._id,
            amount: payment.amountPaid,
            status: payment.status,
            paidDate: payment.paidDate,
          },
          invoice: {
            id: updatedInvoice._id,
            amountPaid: updatedInvoice.amountPaid,
            balanceRemaining: updatedInvoice.balanceRemaining,
            status: updatedInvoice.status,
          },
          stripePayment: {
            id: confirmedPayment.id,
            status: confirmedPayment.status,
            amount: confirmedPayment.amount,
          },
        },
        "Payment confirmed successfully"
      );
    } else {
      // Update payment status to failed
      payment.status = PaymentStatus.FAILED;
      await payment.save();

      return createErrorResponse(
        `Payment confirmation failed: ${confirmedPayment.status}`,
        400
      );
    }
  } catch (error) {
    console.error("Error in PATCH /api/invoices/[id]/stripe-payment:", error);
    return handleApiError(error);
  }
}
