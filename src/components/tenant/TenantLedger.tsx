/**
 * Bendo - Tenant Ledger Component
 * Component for displaying comprehensive tenant financial ledger
 */

"use client";

import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  FileText,
  Download,
  Calendar,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Filter,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

interface LedgerEntry {
  id: string;
  date: string;
  type: "debit" | "credit";
  category: string;
  description: string;
  reference: string;
  debitAmount: number;
  creditAmount: number;
  runningBalance: number;
  status: string;
}
import { formatCurrency } from "@/lib/utils/formatting";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface LedgerSummary {
  tenantName: string;
  propertyName: string;
  periodStart: string;
  periodEnd: string;
  totalDebits: number;
  totalCredits: number;
  currentBalance: number;
  breakdown: Record<string, { debits: number; credits: number }>;
  statusCounts: {
    paidInvoices: number;
    unpaidInvoices: number;
    overdueInvoices: number;
    totalPayments: number;
  };
}

interface TenantLedgerProps {
  tenantId: string;
  leaseId?: string;
  className?: string;
}

export default function TenantLedger({
  tenantId,
  leaseId,
  className,
}: TenantLedgerProps) {
  const { t } = useLocalizationContext();
  const [ledgerData, setLedgerData] = useState<{
    summary: LedgerSummary;
    entries: LedgerEntry[];
    pagination: any;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    startDate: new Date(new Date().getFullYear(), 0, 1)
      .toISOString()
      .split("T")[0],
    endDate: new Date().toISOString().split("T")[0],
    page: 1,
    limit: 50,
  });

  useEffect(() => {
    fetchLedgerData();
  }, [tenantId, leaseId, filters.startDate, filters.endDate, filters.page]);

  const fetchLedgerData = async () => {
    try {
      setLoading(true);

      const params = new URLSearchParams({
        startDate: filters.startDate,
        endDate: filters.endDate,
        page: filters.page.toString(),
        limit: filters.limit.toString(),
      });

      if (leaseId) params.append("leaseId", leaseId);

      const response = await fetch(`/api/tenants/${tenantId}/ledger?${params}`);
      const data = await response.json();

      if (data.success && data.data) {
        setLedgerData(data.data);
      } else {
        toast.error(t("pages.comp.tenant.TenantLedger.failedToLoadLedgerData"));
      }
    } catch (error) {
      console.error("Error fetching ledger:", error);
      toast.error(t("pages.comp.tenant.TenantLedger.failedToLoadLedgerData"));
    } finally {
      setLoading(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      const params = new URLSearchParams({
        startDate: filters.startDate,
        endDate: filters.endDate,
        format: "csv",
      });

      if (leaseId) params.append("leaseId", leaseId);

      const response = await fetch(`/api/tenants/${tenantId}/ledger?${params}`);

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `tenant_ledger_${tenantId}.csv`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        toast.success(t("pages.comp.tenant.TenantLedger.ledgerExportedSuccessfully"));
      } else {
        toast.error(t("pages.comp.tenant.TenantLedger.failedToExportLedger"));
      }
    } catch (error) {
      console.error("Error exporting ledger:", error);
      toast.error(t("pages.comp.tenant.TenantLedger.failedToExportLedger"));
    }
  };

  // const formatCurrency = (amount: number) => {
  //   return new Intl.NumberFormat("en-US", {
  //     style: "currency",
  //     currency: "USD",
  //   }).format(amount);
  // };

  const getEntryTypeIcon = (type: string) => {
    return type === "debit" ? (
      <TrendingUp className="h-4 w-4 text-red-500" />
    ) : (
      <TrendingDown className="h-4 w-4 text-green-500" />
    );
  };

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      paid: { variant: "default" as const, label: t("expenses.status.paid") },
      issued: { variant: "secondary" as const, label: t("transactions.status.issued") },
      overdue: { variant: "destructive" as const, label: t("nav.payments.overdue") },
      partial: { variant: "outline" as const, label: t("transactions.status.partial") },
      completed: { variant: "default" as const, label: t("calendar.status.completed") },
    };

    const config = statusConfig[status as keyof typeof statusConfig] || {
      variant: "outline" as const,
      label: status,
    };

    return <StatusBadge status={status} label={config.label} />;
  };

  if (loading && !ledgerData) {
    return (
      <Card className={className}>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin mr-2" />
          {t("pages.comp.tenant.TenantLedger.loadingLedgerData")}
        </CardContent>
      </Card>
    );
  }

  if (!ledgerData) {
    return (
      <Card className={className}>
        <CardContent className="py-8">
          <Alert>
            <AlertDescription>
              {t("pages.comp.tenant.TenantLedger.noLedgerDataAvailableFor")}
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("leases.ledger.currentBalance")}
            </CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold ${
                ledgerData.summary.currentBalance > 0
                  ? "text-red-600"
                  : "text-green-600"
              }`}
            >
              {formatCurrency(Math.abs(ledgerData.summary.currentBalance))}
            </div>
            <p className="text-xs text-muted-foreground">
              {ledgerData.summary.currentBalance > 0
                ? t("pages.comp.tenant.TenantLedger.amountOwed")
                : t("pages.comp.tenant.TenantLedger.creditBalance")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("pages.comp.tenant.TenantLedger.totalCharges")}</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(ledgerData.summary.totalDebits)}
            </div>
            <p className="text-xs text-muted-foreground">{t("pages.comp.tenant.TenantLedger.periodTotal")}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("pages.comp.tenant.TenantLedger.totalPayments")}
            </CardTitle>
            <TrendingDown className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(ledgerData.summary.totalCredits)}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("pages.comp.tenant.TenantLedger.payments", { totalPayments: ledgerData.summary.statusCounts.totalPayments })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("pages.comp.tenant.TenantLedger.overdueItems")}</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {ledgerData.summary.statusCounts.overdueInvoices}
            </div>
            <p className="text-xs text-muted-foreground">{t("pages.comp.tenant.TenantLedger.invoicesOverdue")}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters and Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {t("pages.dash.tenants.id.ledger.tenantLedger")}
          </CardTitle>
          <CardDescription>
            {t("pages.comp.tenant.TenantLedger.financialHistoryForAt", { tenantName: ledgerData.summary.tenantName, propertyName: ledgerData.summary.propertyName })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-4 mb-6">
            <div className="flex items-center gap-2">
              <Label htmlFor="startDate">{t("pages.comp.tenant.TenantLedger.from")}</Label>
              <Input
                id="startDate"
                type="date"
                value={filters.startDate}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, startDate: e.target.value }))
                }
                className="w-auto"
              />
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="endDate">{t("pages.comp.tenant.TenantLedger.to")}</Label>
              <Input
                id="endDate"
                type="date"
                value={filters.endDate}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, endDate: e.target.value }))
                }
                className="w-auto"
              />
            </div>

            <Button
              variant="outline"
              onClick={handleExportCSV}
              className="ml-auto"
            >
              <Download className="h-4 w-4 mr-2" />
              {t("maintenance.emergency.list.export.exportCsv")}
            </Button>
          </div>

          {/* Ledger Table */}
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("announcements.table.date")}</TableHead>
                  <TableHead>{t("announcements.dialog.create.typeLabel")}</TableHead>
                  <TableHead>{t("admin.roles.dialog.description")}</TableHead>
                  <TableHead>{t("expenses.table.reference")}</TableHead>
                  <TableHead className="text-right">{t("leases.ledger.filter.charges")}</TableHead>
                  <TableHead className="text-right">{t("admin.userDetail.quickStats.payments")}</TableHead>
                  <TableHead className="text-right">{t("leases.invoices.table.balance")}</TableHead>
                  <TableHead>{t("admin.roles.userAssignment.table.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledgerData.entries.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>
                      {new Date(entry.date).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {getEntryTypeIcon(entry.type)}
                        <span className="capitalize">{entry.category}</span>
                      </div>
                    </TableCell>
                    <TableCell>{entry.description}</TableCell>
                    <TableCell>
                      <code className="text-sm">{entry.reference}</code>
                    </TableCell>
                    <TableCell className="text-right">
                      {entry.debitAmount > 0
                        ? formatCurrency(entry.debitAmount)
                        : "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      {entry.creditAmount > 0
                        ? formatCurrency(entry.creditAmount)
                        : "-"}
                    </TableCell>
                    <TableCell
                      className={`text-right font-medium ${
                        entry.runningBalance > 0
                          ? "text-red-600"
                          : "text-green-600"
                      }`}
                    >
                      {formatCurrency(Math.abs(entry.runningBalance))}
                    </TableCell>
                    <TableCell>{getStatusBadge(entry.status)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {ledgerData.pagination?.pages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <div className="text-sm text-muted-foreground">
                {t("leases.pagination.showing", {
                  from: (ledgerData.pagination.page - 1) * ledgerData.pagination.limit + 1,
                  to: Math.min(
                    ledgerData.pagination.page * ledgerData.pagination.limit,
                    ledgerData.pagination.total
                  ),
                  total: ledgerData.pagination.total,
                })}
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, page: prev.page - 1 }))
                  }
                  disabled={ledgerData.pagination.page <= 1}
                >
                  {t("common.previous")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, page: prev.page + 1 }))
                  }
                  disabled={
                    ledgerData.pagination.page >= ledgerData.pagination.pages
                  }
                >
                  {t("common.next")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
