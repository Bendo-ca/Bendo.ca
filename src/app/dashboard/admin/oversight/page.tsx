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
  if (!items.length) {
    return <p className="text-sm text-muted-foreground">No items found.</p>;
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
        <h1 className="text-3xl font-bold tracking-tight">Admin Oversight</h1>
        <Card>
          <CardContent className="flex items-center justify-between gap-4 p-6">
            <p className="text-sm text-muted-foreground">
              {error || "Oversight data is unavailable."}
            </p>
            <Button onClick={() => loadData(true)}>Retry</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Admin Oversight</h1>
          <p className="text-muted-foreground">
            Platform-wide view across tenants, landlords, properties, financials,
            security, compliance, and support.
          </p>
        </div>
        <Button onClick={() => loadData(true)} disabled={isRefreshing}>
          <RefreshCw
            className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard/admin/audit">Full Audit Log</Link>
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
          title="Tenants"
          value={data.totals.tenants}
          description="Tenant portal accounts"
          icon={Users}
        />
        <MetricCard
          title="Landlords"
          value={data.totals.landlords}
          description="Manager/landlord accounts"
          icon={Building2}
        />
        <MetricCard
          title="Open Tickets"
          value={data.totals.openTickets}
          description="Tenant and landlord support work"
          icon={MessageSquareWarning}
        />
        <MetricCard
          title="High-Risk Events"
          value={data.totals.highRiskAuditEvents}
          description="High or critical audit events in 30 days"
          icon={ShieldAlert}
        />
        <MetricCard
          title="Properties"
          value={data.totals.properties}
          description="Portfolio records under oversight"
          icon={Building2}
        />
        <MetricCard
          title="Leases"
          value={data.totals.leases}
          description="Lease records in the platform"
          icon={FileWarning}
        />
        <MetricCard
          title="Overdue Invoices"
          value={data.totals.overdueInvoices}
          description="Invoices needing collection attention"
          icon={WalletCards}
        />
        <MetricCard
          title="Admins"
          value={data.totals.admins}
          description="Platform administrator accounts"
          icon={CheckCircle2}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              Global Activity Feed
            </CardTitle>
            <CardDescription>
              Latest audited actions by tenants, landlords, admins, and system jobs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Risk</TableHead>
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
                    <TableCell>{event.target || "System"}</TableCell>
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
              <CardTitle>Security Center</CardTitle>
              <CardDescription>Login, lockout, and suspicious activity signals.</CardDescription>
            </CardHeader>
            <CardContent>
              <CountList
                items={[
                  {
                    label: "Failed logins in 7 days",
                    count: data.security.failedLoginsLast7Days,
                    severity: data.security.failedLoginsLast7Days ? "warning" : "info",
                  },
                  {
                    label: "Suspicious events in 30 days",
                    count: data.security.suspiciousEventsLast30Days,
                    severity: data.security.suspiciousEventsLast30Days ? "critical" : "info",
                  },
                  {
                    label: "Inactive or blocked accounts",
                    count: data.security.lockedOrBlockedUsers,
                    href: "/dashboard/admin/users",
                    severity: data.security.lockedOrBlockedUsers ? "warning" : "info",
                  },
                  {
                    label: "No recent login",
                    count: data.security.usersWithoutRecentLogin,
                    href: "/dashboard/admin/users",
                  },
                ]}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Audit Mix</CardTitle>
              <CardDescription>Last 30 days by category.</CardDescription>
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
            <CardTitle>Data Quality Center</CardTitle>
            <CardDescription>Broken links and missing fields that need cleanup.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <CountList items={qualityIssues.length ? qualityIssues : data.portfolio.dataQuality} />
            <div className="grid gap-2">
              <Button
                variant="outline"
                onClick={() => runDataQualityAction("backfill_quebec_address_defaults")}
              >
                Backfill Quebec Defaults
              </Button>
              <Button
                variant="outline"
                onClick={() => runDataQualityAction("mark_quebec_profiles_for_review")}
              >
                Mark Quebec Profiles For Review
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Financial Oversight</CardTitle>
            <CardDescription>Collections, unpaid items, and valuation usage.</CardDescription>
          </CardHeader>
          <CardContent>
            <CountList
              items={[
                {
                  label: "Overdue invoices",
                  count: data.financials.overdueInvoices,
                  href: "/dashboard/accounting/invoices/overdue",
                  severity: data.financials.overdueInvoices ? "warning" : "info",
                },
                {
                  label: "Unpaid/failed payments",
                  count: data.financials.unpaidPayments,
                  href: "/dashboard/payments",
                  severity: data.financials.unpaidPayments ? "warning" : "info",
                },
                {
                  label: "Valuation runs in 30 days",
                  count: data.financials.valuationRunsLast30Days,
                  href: "/dashboard/accounting/financial-performance/property-valuation",
                },
                {
                  label: "Valuation exports in 30 days",
                  count: data.financials.valuationExportsLast30Days,
                },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quebec Compliance</CardTitle>
            <CardDescription>Quebec-first records, RL-31 prep, and renewal tracking.</CardDescription>
          </CardHeader>
          <CardContent>
            <CountList
              items={[
                {
                  label: "Quebec financial profiles",
                  count: data.compliance.quebecProfiles,
                  href: "/dashboard/accounting/financial-performance/quebec-toolkit",
                },
                {
                  label: "RL-31 ready profiles",
                  count: data.compliance.rl31ReadyProfiles,
                  href: "/dashboard/accounting/financial-performance/quebec-toolkit",
                },
                {
                  label: "Missing GST/QST classification",
                  count: data.compliance.profilesMissingTaxClassification,
                  href: "/dashboard/accounting/financial-performance/quebec-toolkit",
                  severity: data.compliance.profilesMissingTaxClassification ? "warning" : "info",
                },
                {
                  label: "Renewal notice events in 90 days",
                  count: data.compliance.renewalNoticeEventsLast90Days,
                },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Portfolio Oversight</CardTitle>
            <CardDescription>Property status across the whole platform.</CardDescription>
          </CardHeader>
          <CardContent>
            <CountList items={data.portfolio.byStatus} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Communication Oversight</CardTitle>
            <CardDescription>Messages, failures, and support workload.</CardDescription>
          </CardHeader>
          <CardContent>
            <CountList
              items={[
                {
                  label: "Messages in 30 days",
                  count: data.communications.messagesLast30Days,
                },
                {
                  label: "Failed messages in 30 days",
                  count: data.communications.failedMessagesLast30Days,
                  severity: data.communications.failedMessagesLast30Days ? "warning" : "info",
                },
                ...data.communications.openTicketsByPriority.map((item) => ({
                  ...item,
                  label: `Open tickets: ${item.label}`,
                  href: "/dashboard/tickets",
                })),
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Admin Controls</CardTitle>
            <CardDescription>Operational links for platform supervision.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            <Button asChild variant="outline" className="justify-start">
              <Link href="/dashboard/admin/audit">Search audit logs</Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link href="/dashboard/admin/users">Manage users and status</Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link href="/dashboard/admin/users/roles">Manage roles and permissions</Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link href="/dashboard/admin/errors">Review error monitoring</Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link href="/dashboard/settings/backups">Backups and exports</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <AlertTriangle className="h-3.5 w-3.5" />
        Admin impersonation is represented in the audit schema, but the guarded
        impersonation workflow should be added as a separate high-risk action
        before enabling account switching.
      </p>
    </div>
  );
}
