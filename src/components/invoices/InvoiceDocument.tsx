"use client";

import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import type { CompanyInfo } from "@/lib/utils/company-info";

/**
 * The single on-screen invoice design (Stripe-style document card).
 * Every place that shows an invoice — accounting, leases, previews —
 * renders this component so the layout and branding stay identical.
 * Branding always comes from settings via getCompanyInfo(); nothing here
 * is hardcoded.
 */

export interface InvoiceDocumentLineItem {
  description: string;
  amount: number;
  quantity?: number;
  unitPrice?: number;
}

export interface InvoiceDocumentData {
  invoiceNumber: string;
  status?: string;
  issueDate?: string | Date;
  dueDate?: string | Date;
  billTo: {
    name: string;
    phone?: string;
    email?: string;
    propertyLine?: string;
  };
  unitNumber?: string;
  lineItems: InvoiceDocumentLineItem[];
  subtotal: number;
  taxAmount?: number;
  discountAmount?: number;
  totalAmount: number;
  amountPaid?: number;
  balanceRemaining?: number;
  notes?: string;
}

export function statusPillClasses(status?: string | null): string {
  switch ((status || "").toLowerCase()) {
    case "paid":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800/50";
    case "partial":
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-800/50";
    case "overdue":
      return "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800/50";
    case "issued":
      return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-800/50";
    case "scheduled":
      return "bg-muted text-muted-foreground border-border";
    case "cancelled":
      return "bg-muted text-muted-foreground border-border line-through";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function formatSafeDate(
  value: string | Date | undefined,
  formatter: (d: Date) => string,
): string {
  if (!value) return "—";
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : formatter(parsed);
}

export default function InvoiceDocument({
  invoice,
  companyInfo,
}: {
  invoice: InvoiceDocumentData;
  companyInfo?: CompanyInfo | null;
}) {
  const { t } = useLocalizationContext();
  const { formatCurrency, formatDate } = useLocalizationContext();

  const amountPaid = invoice.amountPaid ?? 0;
  const balanceRemaining =
    invoice.balanceRemaining ?? invoice.totalAmount - amountPaid;

  return (
    <div className="rounded-lg bg-card p-6 sm:p-8 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
      <div className="flex items-start justify-between">
        <h2 className="text-2xl font-semibold">{t("transactions.sourceTypes.invoice")}</h2>
        {companyInfo?.logo ? (
          <div className="relative h-10 w-10 overflow-hidden rounded-md">
            <Image
              src={companyInfo.logo}
              alt={companyInfo.name}
              fill
              sizes="40px"
              className="object-contain"
            />
          </div>
        ) : null}
      </div>

      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 text-sm">
        <dt className="font-medium">{t("pages.comp.invoices.InvoiceDocument.invoiceNumber")}</dt>
        <dd className="text-muted-foreground">{invoice.invoiceNumber}</dd>

        <dt className="font-medium">{t("pages.comp.invoices.InvoiceDocument.dateOfIssue")}</dt>
        <dd className="text-muted-foreground">
          {formatSafeDate(invoice.issueDate, formatDate)}
        </dd>

        <dt className="font-medium">{t("pages.comp.invoices.InvoiceDocument.dateDue")}</dt>
        <dd className="text-muted-foreground">
          {formatSafeDate(invoice.dueDate, formatDate)}
        </dd>

        {invoice.status ? (
          <>
            <dt className="font-medium">{t("admin.roles.userAssignment.table.status")}</dt>
            <dd>
              <Badge
                variant="outline"
                className={`inline-flex h-6 items-center justify-center px-2.5 py-0 leading-none capitalize ${statusPillClasses(invoice.status)}`}
              >
                {invoice.status}
              </Badge>
            </dd>
          </>
        ) : null}
      </dl>

      <div className="mt-6 h-px bg-border" />

      <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("pages.comp.invoices.InvoiceDocument.billFrom")}
          </p>
          <div className="mt-2 space-y-0.5 text-sm">
            <p className="font-semibold">{companyInfo?.name || "—"}</p>
            {companyInfo?.address ? (
              <p className="text-muted-foreground">{companyInfo.address}</p>
            ) : null}
            {companyInfo?.phone ? (
              <p className="text-muted-foreground">{companyInfo.phone}</p>
            ) : null}
            {companyInfo?.email ? (
              <p className="text-muted-foreground">{companyInfo.email}</p>
            ) : null}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("pages.comp.invoices.InvoiceDocument.billTo")}
          </p>
          <div className="mt-2 space-y-0.5 text-sm">
            <p className="font-semibold">{invoice.billTo.name || "—"}</p>
            {invoice.billTo.phone ? (
              <p className="text-muted-foreground">{invoice.billTo.phone}</p>
            ) : null}
            {invoice.billTo.email ? (
              <p className="text-muted-foreground">{invoice.billTo.email}</p>
            ) : null}
            {invoice.billTo.propertyLine ? (
              <p className="text-muted-foreground">
                {invoice.billTo.propertyLine}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-8">
        <h3 className="text-sm font-semibold">{t("pages.comp.invoices.InvoiceDocument.invoiceDetails")}</h3>
        <div className="mt-3 overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left">
                <th className="px-3 py-2 font-medium text-muted-foreground">
                  #
                </th>
                <th className="px-3 py-2 font-medium text-muted-foreground">
                  {t("admin.roles.dialog.description")}
                </th>
                {invoice.unitNumber ? (
                  <th className="px-3 py-2 font-medium text-muted-foreground">
                    {t("admin.userDetail.properties.unit")}
                  </th>
                ) : null}
                <th className="px-3 py-2 text-right font-medium text-muted-foreground">
                  {t("pages.comp.invoices.InvoiceDocument.qty")}
                </th>
                <th className="px-3 py-2 text-right font-medium text-muted-foreground">
                  {t("pages.comp.invoices.InvoiceDocument.unitPrice")}
                </th>
                <th className="px-3 py-2 text-right font-medium text-muted-foreground">
                  {t("dashboard.charts.propertyDistribution.total")}
                </th>
              </tr>
            </thead>
            <tbody>
              {invoice.lineItems?.length ? (
                invoice.lineItems.map((item, idx) => {
                  const qty = item.quantity ?? 1;
                  const unitPrice = item.unitPrice ?? item.amount;
                  return (
                    <tr
                      key={`${item?.description || "line-item"}-${idx}`}
                      className="border-b last:border-b-0"
                    >
                      <td className="px-3 py-2 text-muted-foreground">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2">{item?.description || "—"}</td>
                      {invoice.unitNumber ? (
                        <td className="px-3 py-2">{invoice.unitNumber}</td>
                      ) : null}
                      <td className="px-3 py-2 text-right">{qty}</td>
                      <td className="px-3 py-2 text-right">
                        {formatCurrency(unitPrice)}
                      </td>
                      <td className="px-3 py-2 text-right font-medium">
                        {formatCurrency(item?.amount ?? 0)}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={invoice.unitNumber ? 6 : 5}
                    className="px-3 py-6 text-center text-muted-foreground"
                  >
                    {t("pages.comp.invoices.InvoiceDocument.noLineItems")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex justify-end">
          <dl className="w-full max-w-xs space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">{t("leases.invoices.details.summary.subtotal")}</dt>
              <dd>{formatCurrency(invoice.subtotal ?? 0)}</dd>
            </div>
            {invoice.taxAmount ? (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t("leases.invoices.details.summary.tax")}</dt>
                <dd>{formatCurrency(invoice.taxAmount)}</dd>
              </div>
            ) : null}
            {invoice.discountAmount ? (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t("pages.comp.invoices.InvoiceDocument.discount")}</dt>
                <dd className="text-red-600">
                  -{formatCurrency(invoice.discountAmount)}
                </dd>
              </div>
            ) : null}
            <div className="flex justify-between border-t pt-3 text-base font-semibold">
              <dt>{t("dashboard.charts.propertyDistribution.total")}</dt>
              <dd>{formatCurrency(invoice.totalAmount ?? 0)}</dd>
            </div>
            {amountPaid > 0 ? (
              <>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">{t("pages.comp.invoices.InvoiceDocument.amountPaid")}</dt>
                  <dd className="text-emerald-600">
                    {formatCurrency(amountPaid)}
                  </dd>
                </div>
                <div className="flex justify-between font-medium">
                  <dt>{t("pages.comp.invoices.InvoiceDocument.balanceDue")}</dt>
                  <dd>{formatCurrency(Math.max(0, balanceRemaining))}</dd>
                </div>
              </>
            ) : null}
          </dl>
        </div>

        {invoice.notes ? (
          <div className="mt-6 rounded-md bg-muted/30 p-3 text-sm shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <p className="font-medium">{t("calendar.details.notes")}</p>
            <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
              {invoice.notes}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
