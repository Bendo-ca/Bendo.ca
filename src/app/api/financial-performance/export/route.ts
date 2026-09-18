import { NextRequest } from "next/server";
import { Expense, FinancialEntry, MortgagePayment, Payment, Property } from "@/models";
import {
  createErrorResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { parseFinancialContext } from "@/lib/finance/reporting-context";
import { createCsv } from "@/lib/finance/csv";
import { fromMinorUnits, toMinorUnits } from "@/lib/finance/money";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { PaymentStatus } from "@/types";

export const GET = withPermissionAndDB(["financial_export", "financial_reports"])(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const context = await parseFinancialContext(user, request);
      if (!context.propertyIds.length) return createErrorResponse("No authorized properties are available", 404);
      const propertyIds = context.propertyIds;
      const [properties, payments, expenses, mortgagePayments, entries] = await Promise.all([
        Property.find({ _id: { $in: propertyIds } }).select("name units._id units.unitNumber").lean(),
        Payment.find({
          propertyId: { $in: propertyIds },
          status: { $in: [PaymentStatus.PAID, PaymentStatus.PARTIAL] },
          paidDate: { $gte: context.startDate, $lte: context.endDate },
          deletedAt: null,
        }).populate("tenantId", "firstName lastName").lean(),
        Expense.find({
          propertyId: { $in: propertyIds },
          date: { $gte: context.startDate, $lte: context.endDate },
          deletedAt: null,
        }).lean(),
        MortgagePayment.find({
          propertyId: { $in: propertyIds },
          paymentDate: { $gte: context.startDate, $lte: context.endDate },
          status: "paid",
        }).lean(),
        FinancialEntry.find({
          organizationKey: SINGLE_COMPANY_KEY,
          propertyId: { $in: propertyIds },
          transactionDate: { $gte: context.startDate, $lte: context.endDate },
          status: "posted",
        }).lean(),
      ]);
      const propertyMap = new Map(properties.map((property) => [String(property._id), property]));
      const unitName = (propertyId: unknown, unitId: unknown) =>
        propertyMap.get(String(propertyId))?.units?.find((unit) => String(unit._id) === String(unitId))?.unitNumber || "";
      const propertyName = (id: unknown) => propertyMap.get(String(id))?.name || "";
      const rows: unknown[][] = [];

      for (const payment of payments) {
        const tenant = payment.tenantId as unknown as { firstName?: string; lastName?: string };
        const amount = payment.amountPaid || payment.amount;
        rows.push([
          payment.paidDate?.toISOString().slice(0, 10), payment.paidDate?.toISOString().slice(0, 10),
          propertyName(payment.propertyId), unitName(payment.propertyId, payment.unitId),
          [tenant?.firstName, tenant?.lastName].filter(Boolean).join(" "), payment.description,
          String(payment._id), payment.type, "rental_revenue", "", amount,
          0, amount, context.currency, payment.status, "cash", `payment:${payment._id}`, payment.receiptUrl || "", payment.notes || "",
        ]);
      }
      for (const expense of expenses) {
        const minor = BigInt(expense.amountMinor ?? Number(toMinorUnits(expense.amount)));
        rows.push([
          expense.date.toISOString().slice(0, 10), expense.paymentDate?.toISOString().slice(0, 10) || "",
          propertyName(expense.propertyId), unitName(expense.propertyId, expense.unitId), expense.vendorName || "",
          expense.description, expense.referenceNumber || expense.expenseNumber, expense.category,
          expense.financialClassification || "uncategorized", fromMinorUnits(minor), "",
          expense.taxMinor ? fromMinorUnits(BigInt(expense.taxMinor)) : expense.taxAmount || 0,
          fromMinorUnits(minor), expense.currency || context.currency, expense.status,
          context.basis, `expense:${expense._id}`, expense.receiptUrl || "", expense.notes || "",
        ]);
      }
      for (const payment of mortgagePayments) {
        rows.push([
          payment.scheduledDate.toISOString().slice(0, 10), payment.paymentDate?.toISOString().slice(0, 10) || "",
          propertyName(payment.propertyId), "", "", "Mortgage payment", String(payment._id), "mortgage_payment",
          "financing", fromMinorUnits(BigInt(payment.totalMinor)), "", 0, fromMinorUnits(BigInt(payment.totalMinor)),
          context.currency, payment.status, context.basis, `mortgage_payment:${payment._id}`, payment.attachmentIds.join(";"), payment.notes || "",
        ]);
      }
      for (const entry of entries) {
        const isInflow = ["rental_revenue", "other_property_revenue", "owner_contribution"].includes(entry.classification);
        rows.push([
          entry.transactionDate.toISOString().slice(0, 10), entry.paymentDate?.toISOString().slice(0, 10) || "",
          propertyName(entry.propertyId), unitName(entry.propertyId, entry.unitId), entry.vendorName || "",
          entry.description, entry.referenceNumber || String(entry._id), String(entry.categoryId), entry.classification,
          isInflow ? "" : fromMinorUnits(BigInt(entry.totalMinor)), isInflow ? fromMinorUnits(BigInt(entry.totalMinor)) : "",
          fromMinorUnits(BigInt(entry.taxMinor)), fromMinorUnits(BigInt(entry.totalMinor)), entry.currency, entry.status,
          entry.basis, `financial_entry:${entry._id}`, entry.attachmentIds.join(";"), entry.notes || "",
        ]);
      }
      rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[16]).localeCompare(String(b[16])));
      const csv = createCsv(
        ["Transaction date", "Payment date", "Property", "Unit", "Tenant or vendor", "Description", "Reference", "Financial category", "Classification", "Debit or outflow", "Credit or inflow", "Tax", "Total", "Currency", "Payment status", "Cash or accrual", "Source record", "Attachment reference", "Notes"],
        rows,
      );
      return new Response(`\uFEFF${csv}`, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="bendo-accountant-export-${context.startDate.toISOString().slice(0, 10)}-${context.endDate.toISOString().slice(0, 10)}.csv"`,
          "cache-control": "private, no-store",
        },
      });
    } catch (error) {
      return handleApiError(error);
    }
  },
);
