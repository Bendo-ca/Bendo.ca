/**
 * Bendo - Invoice Table Component
 * Comprehensive table for displaying and managing tenant invoices across all leases
 */

"use client";

import React, { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
} from "@/components/ui/pagination";
import { GlobalPagination } from "@/components/ui/global-pagination";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import {
  FileText,
  DollarSign,
  Download,
  Eye,
  MoreHorizontal,
  CreditCard,
  Building2,
  Calendar,
} from "lucide-react";

export interface TenantInvoice {
  _id: string;
  invoiceNumber: string;
  unitNumber?: string;
  propertyId?: {
    _id: string;
    name: string;
  } | null;
  leaseId: string | { _id: string };
  issueDate: string;
  dueDate: string;
  status: string;
  totalAmount: number;
  balanceRemaining: number;
  daysOverdue: number;
  lineItems: Array<{
    description: string;
    amount: number;
  }>;
}

interface InvoiceTableProps {
  invoices: TenantInvoice[];
  onInvoiceAction?: (action: string, invoice: TenantInvoice) => void;
  className?: string;
}

const ITEMS_PER_PAGE = 12;
import { formatCurrency } from "@/lib/utils/formatting";

export default function InvoiceTable({
  invoices,
  onInvoiceAction,
  className,
}: InvoiceTableProps) {
  const { t, currentLocale } = useLocalizationContext();
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(ITEMS_PER_PAGE);
  const [selectedInvoice, setSelectedInvoice] =
    useState<TenantInvoice | null>(null);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);

  // When the parent filters the list down, the current page can fall past the
  // end of the data — snap back so the table never renders empty.
  const totalPages = Math.max(1, Math.ceil(invoices.length / pageSize));
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [currentPage, totalPages]);

  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentInvoices = invoices.slice(startIndex, endIndex);

  // const formatCurrency = (amount: number) => {
  //   return new Intl.NumberFormat("en-US", {
  //     style: "currency",
  //     currency: "USD",
  //   }).format(amount);
  // };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString(currentLocale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const getStatusBadge = (invoice: TenantInvoice) => {
    switch (invoice.status.toLowerCase()) {
      case "paid":
        return <StatusBadge status="paid" label={t("expenses.status.paid")} />;
      case "overdue":
        return <StatusBadge status="overdue" label={t("nav.payments.overdue")} />;
      case "partial":
        return <StatusBadge status="partial" label={t("transactions.status.partial")} />;
      case "issued":
      default:
        return <StatusBadge status="issued" label={t("transactions.status.issued")} />;
    }
  };

  const getOverdueDisplay = (invoice: TenantInvoice) => {
    if (invoice.status === "paid") {
      return <span className="text-sm text-green-600">{t("expenses.status.paid")}</span>;
    }

    if (invoice.daysOverdue > 0) {
      return (
        <span className="text-sm text-red-600 font-medium">
          {t("pages.comp.tenant.InvoiceTable.daysOverdue", { daysOverdue: invoice.daysOverdue })}
        </span>
      );
    }

    const daysUntilDue = Math.ceil(
      (new Date(invoice.dueDate).getTime() - new Date().getTime()) /
        (1000 * 60 * 60 * 24)
    );

    if (daysUntilDue === 0) {
      return (
        <span className="text-sm text-orange-600 font-medium">{t("pages.comp.tenant.InvoiceTable.dueToday")}</span>
      );
    } else if (daysUntilDue > 0) {
      return (
        <span className="text-sm text-muted-foreground">
          {t("pages.comp.tenant.InvoiceTable.dueInDays", { daysUntilDue })}
        </span>
      );
    }

    return null;
  };

  const handleAction = (action: string, invoice: TenantInvoice) => {
    if (action === "view-details") {
      setSelectedInvoice(invoice);
      setShowDetailsDialog(true);
    } else if (onInvoiceAction) {
      onInvoiceAction(action, invoice);
    }
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };
  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
  };

  return (
    <div className={`space-y-4 ${className}`}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {t("pages.comp.tenant.InvoiceTable.allInvoices", { count: invoices.length })}
          </CardTitle>
          <CardDescription>
            {t("pages.comp.tenant.InvoiceTable.viewAndManageInvoicesAcross")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t("tenants.details.invoiceHistory.emptyTitle")}</h3>
              <p className="text-muted-foreground">
                {t("pages.comp.tenant.InvoiceTable.youDonTHaveAny")}
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("leases.invoices.table.invoiceNumber")}</TableHead>
                      <TableHead>{t("admin.userDetail.properties.property")}</TableHead>
                      <TableHead>
                        {t("properties.form.units.fields.unitNumber")}
                      </TableHead>
                      <TableHead>{t("expenses.table.amount")}</TableHead>
                      <TableHead>{t("leases.details.payments.fields.dueDate")}</TableHead>
                      <TableHead>{t("admin.roles.userAssignment.table.status")}</TableHead>
                      <TableHead>{t("payments.overdue.filters.sortDaysOverdue")}</TableHead>
                      <TableHead className="text-right">{t("admin.roles.userAssignment.table.actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentInvoices.map((invoice) => (
                      <TableRow key={invoice._id}>
                        <TableCell>
                          <div className="flex flex-col">
                            <div className="font-medium">
                              {invoice.invoiceNumber}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {t("pages.comp.tenant.InvoiceTable.issued", { formatDate: formatDate(invoice.issueDate) })}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Building2 className="h-4 w-4 text-muted-foreground" />
                            <span className="font-medium">
                              {invoice.propertyId?.name || "N/A"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="font-medium">
                          {invoice.unitNumber || "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <div className="font-medium">
                              {formatCurrency(invoice.totalAmount)}
                            </div>
                            {invoice.balanceRemaining > 0 &&
                              invoice.balanceRemaining <
                                invoice.totalAmount && (
                                <div className="text-xs text-muted-foreground">
                                  {t("pages.comp.tenant.InvoiceTable.balance", { formatCurrency: formatCurrency(invoice.balanceRemaining) })}
                                </div>
                              )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-muted-foreground" />
                            {formatDate(invoice.dueDate)}
                          </div>
                        </TableCell>
                        <TableCell>{getStatusBadge(invoice)}</TableCell>
                        <TableCell>{getOverdueDisplay(invoice)}</TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" className="h-8 w-8 p-0">
                                <span className="sr-only">{t("leases.documents.actions.openMenu")}</span>
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() =>
                                  handleAction("view-details", invoice)
                                }
                              >
                                <Eye className="mr-2 h-4 w-4" />
                                {t("admin.users.viewDetails")}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  handleAction("download-pdf", invoice)
                                }
                              >
                                <Download className="mr-2 h-4 w-4" />
                                {t("leases.expiring.table.downloadPdf")}
                              </DropdownMenuItem>
                              {invoice.status !== "paid" && (
                                <DropdownMenuItem
                                  onClick={() =>
                                    handleAction("make-payment", invoice)
                                  }
                                >
                                  <CreditCard className="mr-2 h-4 w-4" />
                                  {t("pages.comp.tenant.InvoiceTable.makePayment")}
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <GlobalPagination
                currentPage={currentPage}
                totalPages={Math.max(1, Math.ceil(invoices.length / pageSize))}
                totalItems={invoices.length}
                pageSize={pageSize}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
                showingLabel={t("common.showing", { defaultValue: "Showing" })}
                previousLabel={t("common.previous", { defaultValue: "Previous" })}
                nextLabel={t("common.next", { defaultValue: "Next" })}
                pageLabel={t("common.page", { defaultValue: "Page" })}
                ofLabel={t("common.of", { defaultValue: "of" })}
                itemsPerPageLabel={t("common.perPage", { defaultValue: "per page" })}
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Invoice Details Dialog */}
      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              {t("pages.comp.tenant.InvoiceTable.invoiceDetails", { invoiceNumber: selectedInvoice?.invoiceNumber })}
            </DialogTitle>
            <DialogDescription>
              {t("pages.comp.tenant.InvoiceTable.completeInvoiceInformationAndLine")}
            </DialogDescription>
          </DialogHeader>

          {selectedInvoice && (
            <div className="space-y-6">
              {/* Invoice Header */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">{t("leases.invoices.edit.summary.title")}</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">
                      {t("leases.invoices.edit.form.invoiceNumber.label")}
                    </label>
                    <p className="text-lg font-semibold">
                      {selectedInvoice.invoiceNumber}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">
                      {t("admin.userDetail.properties.property")}
                    </label>
                    <p className="font-semibold">
                      {selectedInvoice.propertyId?.name || "N/A"}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">
                      {t("properties.form.units.fields.unitNumber")}
                    </label>
                    <p className="font-semibold">
                      {selectedInvoice.unitNumber || "—"}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">
                      {t("leases.invoices.details.info.issueDate")}
                    </label>
                    <p>{formatDate(selectedInvoice.issueDate)}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">
                      {t("leases.details.payments.fields.dueDate")}
                    </label>
                    <p>{formatDate(selectedInvoice.dueDate)}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">
                      {t("admin.roles.userAssignment.table.status")}
                    </label>
                    <div className="mt-1">
                      {getStatusBadge(selectedInvoice)}
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">
                      {t("leases.invoices.details.summary.totalAmount")}
                    </label>
                    <p className="text-lg font-semibold">
                      {formatCurrency(selectedInvoice.totalAmount)}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Line Items */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">{t("leases.invoices.details.lineItems.title")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {selectedInvoice.lineItems.map((item, index) => (
                      <div
                        key={index}
                        className="flex justify-between items-center py-2 border-b last:border-b-0"
                      >
                        <span>{item.description}</span>
                        <span className="font-semibold">
                          {formatCurrency(item.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between items-center pt-4 border-t font-semibold text-lg">
                    <span>{t("dashboard.charts.propertyDistribution.total")}</span>
                    <span>{formatCurrency(selectedInvoice.totalAmount)}</span>
                  </div>
                  {selectedInvoice.balanceRemaining > 0 &&
                    selectedInvoice.balanceRemaining <
                      selectedInvoice.totalAmount && (
                      <div className="flex justify-between items-center pt-2 text-orange-600">
                        <span>{t("leases.invoices.details.summary.balanceRemaining")}</span>
                        <span className="font-semibold">
                          {formatCurrency(selectedInvoice.balanceRemaining)}
                        </span>
                      </div>
                    )}
                </CardContent>
              </Card>

              {/* Actions */}
              <div className="flex flex-wrap gap-2 pt-4 border-t">
                <Button
                  onClick={() => handleAction("download-pdf", selectedInvoice)}
                >
                  <Download className="mr-2 h-4 w-4" />
                  {t("leases.expiring.table.downloadPdf")}
                </Button>
                {selectedInvoice.status !== "paid" && (
                  <Button
                    onClick={() =>
                      handleAction("make-payment", selectedInvoice)
                    }
                  >
                    <CreditCard className="mr-2 h-4 w-4" />
                    {t("pages.comp.tenant.InvoiceTable.makePayment")}
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
