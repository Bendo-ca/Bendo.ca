"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileWarning,
  MessageSquareWarning,
  RefreshCw,
  ShieldAlert,
  Users,
  WalletCards,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminOversightResponse } from "@/lib/services/admin-oversight.service";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
const severityVariant = (severity?: string) => {
  if (severity === "critical" || severity === "high") return "destructive";
  if (severity === "warning" || severity === "medium") return "secondary";
  return "outline";
};

function numberFormat(value?: number) {
  return Number(value || 0).toLocaleString("en-CA");
}

function dateFormat(value?: string) {
  if (!value) return "Unknown";
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: number;
  description: string;
  icon: ComponentType<{ className?: string }>;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{numberFormat(value)}</div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}

function CountList({
  items,
}: {
  items: Array<{ label: string; count: number; href?: string; severity?: string }>;
}) {
  const { t } = useLocalizationContext();
  if (!items.length) {
    return <p className="text-sm text-muted-foreground">{t("pages.dash.admin.oversight.noItemsFound")}</p>;
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const content = (
          <div className="flex items-center justify-between gap-3 rounded-md border p-3">
            <span className="text-sm font-medium">{item.label}</span>
            <Badge variant={severityVariant(item.severity)}>
              {numberFormat(item.count)}
            </Badge>
          </div>
        );

        return item.href ? (
          <Link key={item.label} href={item.href}>
            {content}
          </Link>
        ) : (
          <div key={item.label}>{content}</div>
        );
      })}
    </div>
  );
}

export default function AdminOversightPage() {
  const { t } = useLocalizationContext();
  const [data, setData] = useState<AdminOversightResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async (refresh = false) => {
    refresh ? setIsRefreshing(true) : setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/oversight");
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error || "Unable to load oversight data");
      }
      setData(result?.data ?? result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load oversight");
    } finally {
      refresh ? setIsRefreshing(false) : setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const qualityIssues = useMemo(
    () => data?.portfolio.dataQuality.filter((item) => item.count > 0) ?? [],
    [data]
  );

  const runDataQualityAction = async (action: string) => {
    setActionMessage(null);
    const response = await fetch("/api/admin/data-quality", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      setActionMessage(result?.error || "Action failed");
      return;
    }
    setActionMessage(
      `Updated ${result?.data?.modified ?? 0} record(s). Oversight data refreshed.`
    );
    await loadData(true);
  };

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-32" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4 p-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("pages.dash.admin.oversight.adminOversight")}</h1>
        <Card>
          <CardContent className="flex items-center justify-between gap-4 p-6">
            <p className="text-sm text-muted-foreground">
              {error || t("pages.dash.admin.oversight.oversightDataIsUnavailable")}
            </p>
            <Button onClick={() => loadData(true)}>{t("announcements.actions.retry")}</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("pages.dash.admin.oversight.adminOversight")}</h1>
          <p className="text-muted-foreground">
            {t("pages.dash.admin.oversight.platformWideViewAcrossTenants")}
          </p>
        </div>
        <Button onClick={() => loadData(true)} disabled={isRefreshing}>
          <RefreshCw
            className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
          />
          {t("admin.roles.refresh")}
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard/admin/audit">{t("pages.dash.admin.oversight.fullAuditLog")}</Link>
        </Button>
      </div>

      {actionMessage && (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">
            {actionMessage}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title={t("nav.tenants")}
          value={data.totals.tenants}
          description={t("pages.dash.admin.oversight.tenantPortalAccounts")}
          icon={Users}
        />
        <MetricCard
          title={t("pages.dash.admin.oversight.landlords")}
          value={data.totals.landlords}
          description={t("pages.dash.admin.oversight.managerLandlordAccounts")}
          icon={Building2}
        />
        <MetricCard
          title={t("pages.dash.admin.oversight.openTickets")}
          value={data.totals.openTickets}
          description={t("pages.dash.admin.oversight.tenantAndLandlordSupportWork")}
          icon={MessageSquareWarning}
        />
        <MetricCard
          title={t("pages.dash.admin.oversight.highRiskEvents")}
          value={data.totals.highRiskAuditEvents}
          description={t("pages.dash.admin.oversight.highOrCriticalAuditEvents")}
          icon={ShieldAlert}
        />
        <MetricCard
          title={t("admin.stats.properties")}
          value={data.totals.properties}
          description={t("pages.dash.admin.oversight.portfolioRecordsUnderOversight")}
          icon={Building2}
        />
        <MetricCard
          title={t("admin.userDetail.quickStats.leases")}
          value={data.totals.leases}
          description={t("pages.dash.admin.oversight.leaseRecordsInThePlatform")}
          icon={FileWarning}
        />
        <MetricCard
          title={t("dashboard.mobile.metrics.overduePayments.title")}
          value={data.totals.overdueInvoices}
          description={t("pages.dash.admin.oversight.invoicesNeedingCollectionAttention")}
          icon={WalletCards}
        />
        <MetricCard
          title={t("admin.usersPage.stats.admins")}
          value={data.totals.admins}
          description={t("pages.dash.admin.oversight.platformAdministratorAccounts")}
          icon={CheckCircle2}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              {t("pages.dash.admin.oversight.globalActivityFeed")}
            </CardTitle>
            <CardDescription>
              {t("pages.dash.admin.oversight.latestAuditedActionsByTenants")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("pages.dash.admin.oversight.when")}</TableHead>
                  <TableHead>{t("pages.dash.admin.oversight.actor")}</TableHead>
                  <TableHead>{t("pages.dash.admin.oversight.action")}</TableHead>
                  <TableHead>{t("pages.dash.admin.oversight.target")}</TableHead>
                  <TableHead>{t("pages.dash.admin.oversight.risk")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.activity.recent.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {dateFormat(event.timestamp)}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{event.actor}</div>
                      <div className="text-xs text-muted-foreground">
                        {event.role || event.category}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{event.action}</div>
                      <div className="max-w-md truncate text-xs text-muted-foreground">
                        {event.description}
                      </div>
                    </TableCell>
                    <TableCell>{event.target || t("admin.roles.permissions.audit_logs.category")}</TableCell>
                    <TableCell>
                      <Badge variant={severityVariant(event.severity)}>
                        {event.severity}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("pages.dash.admin.oversight.securityCenter")}</CardTitle>
              <CardDescription>{t("pages.dash.admin.oversight.loginLockoutAndSuspiciousActivity")}</CardDescription>
            </CardHeader>
            <CardContent>
              <CountList
                items={[
                  {
                    label: t("pages.dash.admin.oversight.failedLoginsIn7Days"),
                    count: data.security.failedLoginsLast7Days,
                    severity: data.security.failedLoginsLast7Days ? "warning" : "info",
                  },
                  {
                    label: t("pages.dash.admin.oversight.suspiciousEventsIn30Days"),
                    count: data.security.suspiciousEventsLast30Days,
                    severity: data.security.suspiciousEventsLast30Days ? "critical" : "info",
                  },
                  {
                    label: t("pages.dash.admin.oversight.inactiveOrBlockedAccounts"),
                    count: data.security.lockedOrBlockedUsers,
                    href: "/dashboard/admin/users",
                    severity: data.security.lockedOrBlockedUsers ? "warning" : "info",
                  },
                  {
                    label: t("pages.dash.admin.oversight.noRecentLogin"),
                    count: data.security.usersWithoutRecentLogin,
                    href: "/dashboard/admin/users",
                  },
                ]}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("pages.dash.admin.oversight.auditMix")}</CardTitle>
              <CardDescription>{t("pages.dash.admin.oversight.last30DaysByCategory")}</CardDescription>
            </CardHeader>
            <CardContent>
              <CountList items={data.activity.byCategory} />
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t("pages.dash.admin.oversight.dataQualityCenter")}</CardTitle>
            <CardDescription>{t("pages.dash.admin.oversight.brokenLinksAndMissingFields")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <CountList items={qualityIssues.length ? qualityIssues : data.portfolio.dataQuality} />
            <div className="grid gap-2">
              <Button
                variant="outline"
                onClick={() => runDataQualityAction("backfill_quebec_address_defaults")}
              >
                {t("pages.dash.admin.oversight.backfillQuebecDefaults")}
              </Button>
              <Button
                variant="outline"
                onClick={() => runDataQualityAction("mark_quebec_profiles_for_review")}
              >
                {t("pages.dash.admin.oversight.markQuebecProfilesForReview")}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("pages.dash.admin.oversight.financialOversight")}</CardTitle>
            <CardDescription>{t("pages.dash.admin.oversight.collectionsUnpaidItemsAndValuation")}</CardDescription>
          </CardHeader>
          <CardContent>
            <CountList
              items={[
                {
                  label: t("pages.dash.admin.oversight.overdueInvoices"),
                  count: data.financials.overdueInvoices,
                  href: "/dashboard/accounting/invoices/overdue",
                  severity: data.financials.overdueInvoices ? "warning" : "info",
                },
                {
                  label: t("pages.dash.admin.oversight.unpaidFailedPayments"),
                  count: data.financials.unpaidPayments,
                  href: "/dashboard/payments",
                  severity: data.financials.unpaidPayments ? "warning" : "info",
                },
                {
                  label: t("pages.dash.admin.oversight.valuationRunsIn30Days"),
                  count: data.financials.valuationRunsLast30Days,
                  href: "/dashboard/accounting/financial-performance/property-valuation",
                },
                {
                  label: t("pages.dash.admin.oversight.valuationExportsIn30Days"),
                  count: data.financials.valuationExportsLast30Days,
                },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("pages.dash.admin.oversight.quebecCompliance")}</CardTitle>
            <CardDescription>{t("pages.dash.admin.oversight.quebecFirstRecordsRl31")}</CardDescription>
          </CardHeader>
          <CardContent>
            <CountList
              items={[
                {
                  label: t("pages.dash.admin.oversight.quebecFinancialProfiles"),
                  count: data.compliance.quebecProfiles,
                  href: "/dashboard/accounting/financial-performance/quebec-toolkit",
                },
                {
                  label: t("pages.dash.admin.oversight.rl31ReadyProfiles"),
                  count: data.compliance.rl31ReadyProfiles,
                  href: "/dashboard/accounting/financial-performance/quebec-toolkit",
                },
                {
                  label: t("pages.dash.admin.oversight.missingGstQstClassification"),
                  count: data.compliance.profilesMissingTaxClassification,
                  href: "/dashboard/accounting/financial-performance/quebec-toolkit",
                  severity: data.compliance.profilesMissingTaxClassification ? "warning" : "info",
                },
                {
                  label: t("pages.dash.admin.oversight.renewalNoticeEventsIn90"),
                  count: data.compliance.renewalNoticeEventsLast90Days,
                },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("pages.dash.admin.oversight.portfolioOversight")}</CardTitle>
            <CardDescription>{t("pages.dash.admin.oversight.propertyStatusAcrossTheWhole")}</CardDescription>
          </CardHeader>
          <CardContent>
            <CountList items={data.portfolio.byStatus} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("pages.dash.admin.oversight.communicationOversight")}</CardTitle>
            <CardDescription>{t("pages.dash.admin.oversight.messagesFailuresAndSupportWorkload")}</CardDescription>
          </CardHeader>
          <CardContent>
            <CountList
              items={[
                {
                  label: t("pages.dash.admin.oversight.messagesIn30Days"),
                  count: data.communications.messagesLast30Days,
                },
                {
                  label: t("pages.dash.admin.oversight.failedMessagesIn30Days"),
                  count: data.communications.failedMessagesLast30Days,
                  severity: data.communications.failedMessagesLast30Days ? "warning" : "info",
                },
                ...data.communications.openTicketsByPriority.map((item) => ({
                  ...item,
                  label: t("pages.dash.admin.oversight.openTickets2", { label: item.label }),
                  href: "/dashboard/tickets",
                })),
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("pages.dash.admin.oversight.adminControls")}</CardTitle>
            <CardDescription>{t("pages.dash.admin.oversight.operationalLinksForPlatformSupervision")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            <Button asChild variant="outline" className="justify-start">
              <Link href="/dashboard/admin/audit">{t("pages.dash.admin.oversight.searchAuditLogs")}</Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link href="/dashboard/admin/users">{t("pages.dash.admin.oversight.manageUsersAndStatus")}</Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link href="/dashboard/admin/users/roles">{t("admin.roles.permissions.role_management.description")}</Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link href="/dashboard/admin/errors">{t("pages.dash.admin.oversight.reviewErrorMonitoring")}</Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link href="/dashboard/settings/backups">{t("pages.dash.admin.oversight.backupsAndExports")}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <AlertTriangle className="h-3.5 w-3.5" />
        {t("pages.dash.admin.oversight.adminImpersonationIsRepresentedIn")}
      </p>
    </div>
  );
}
