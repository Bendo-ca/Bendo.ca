"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Download, RefreshCw, Search, ShieldCheck } from "lucide-react";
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

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
type AuditLogRow = {
  _id: string;
  category: string;
  action: string;
  severity: string;
  description: string;
  resourceType?: string;
  resourceId?: string;
  resourceName?: string;
  userEmail?: string;
  userRole?: string;
  userId?: { _id: string; firstName?: string; lastName?: string; email?: string };
  ipAddress?: string;
  tags?: string[];
  timestamp: string;
};

const categories = [
  "",
  "authentication",
  "user_management",
  "property_management",
  "tenant_management",
  "lease_management",
  "payment_management",
  "financial_management",
  "maintenance_management",
  "document_management",
  "system_configuration",
  "data_export",
  "compliance",
  "security",
  "communication",
];

const severities = ["", "low", "medium", "high", "critical"];

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function actorName(row: AuditLogRow) {
  return (
    `${row.userId?.firstName ?? ""} ${row.userId?.lastName ?? ""}`.trim() ||
    row.userId?.email ||
    row.userEmail ||
    "System"
  );
}

function severityVariant(severity: string) {
  if (severity === "critical" || severity === "high") return "destructive";
  if (severity === "medium") return "secondary";
  return "outline";
}

export default function AuditLogPage() {
  const { t } = useLocalizationContext();
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [severity, setSeverity] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  const params = useMemo(() => {
    const next = new URLSearchParams();
    next.set("limit", "100");
    if (search.trim()) next.set("search", search.trim());
    if (category) next.set("category", category);
    if (severity) next.set("severity", severity);
    return next;
  }, [search, category, severity]);

  const loadLogs = async (refresh = false) => {
    refresh ? setIsRefreshing(true) : setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/audit?${params.toString()}`);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || "Unable to load audit logs");
      setLogs(result?.data?.logs ?? []);
      setSelected([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load audit logs");
    } finally {
      refresh ? setIsRefreshing(false) : setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [params]);

  const toggleSelected = (id: string) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  const markReviewed = async () => {
    if (!selected.length) return;
    const response = await fetch("/api/audit", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: selected }),
    });
    if (response.ok) await loadLogs(true);
  };

  const exportHref = `/api/audit/export?${params.toString()}`;

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("admin.roles.permissions.audit_logs.name")}</h1>
          <p className="text-muted-foreground">
            {t("pages.dash.admin.audit.searchablePlatformAuditTrailFor")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href={exportHref}>
              <Download className="mr-2 h-4 w-4" />
              {t("maintenance.emergency.list.export.exportCsv")}
            </a>
          </Button>
          <Button onClick={() => loadLogs(true)} disabled={isRefreshing}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            {t("admin.roles.refresh")}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("maintenance.emergency.list.filters.title")}</CardTitle>
          <CardDescription>{t("pages.dash.admin.audit.filterByKeywordCategoryOr")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-[1fr_220px_180px]">
          <label className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              className="h-10 w-full rounded-md border bg-background pl-9 pr-3 text-sm"
              placeholder={t("pages.dash.admin.audit.searchDescriptionResourceActorEmail")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <select
            className="h-10 rounded-md border bg-background px-3 text-sm"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {categories.map((item) => (
              <option key={item || "all"} value={item}>
                {item || t("pages.dash.admin.audit.allCategories")}
              </option>
            ))}
          </select>
          <select
            className="h-10 rounded-md border bg-background px-3 text-sm"
            value={severity}
            onChange={(event) => setSeverity(event.target.value)}
          >
            {severities.map((item) => (
              <option key={item || "all"} value={item}>
                {item || t("pages.dash.admin.audit.allSeverities")}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t("calendar.settings.tabs.events")}</CardTitle>
            <CardDescription>{t("pages.dash.admin.audit.newestMatchingAuditEvents", { count: logs.length })}</CardDescription>
          </div>
          <Button variant="outline" disabled={!selected.length} onClick={markReviewed}>
            <ShieldCheck className="mr-2 h-4 w-4" />
            {t("pages.dash.admin.audit.markReviewed")}
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 8 }).map((_, index) => (
                <Skeleton key={index} className="h-12" />
              ))}
            </div>
          ) : error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10" />
                  <TableHead>{t("pages.dash.admin.audit.when")}</TableHead>
                  <TableHead>{t("pages.dash.admin.audit.actor")}</TableHead>
                  <TableHead>{t("announcements.filter.type.event")}</TableHead>
                  <TableHead>{t("pages.dash.admin.audit.resource")}</TableHead>
                  <TableHead>IP</TableHead>
                  <TableHead>{t("payments.overdue.table.severity")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((row) => (
                  <TableRow key={row._id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={selected.includes(row._id)}
                        onChange={() => toggleSelected(row._id)}
                      />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDate(row.timestamp)}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{actorName(row)}</div>
                      <div className="text-xs text-muted-foreground">
                        {row.userRole || row.userId?.email}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{row.action}</div>
                      <div className="max-w-lg truncate text-xs text-muted-foreground">
                        {row.description}
                      </div>
                      {!!row.tags?.length && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {row.tags.slice(0, 4).map((tag) => (
                            <Badge key={tag} variant="outline" className="text-[10px]">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div>{row.resourceName || row.resourceType || t("admin.roles.permissions.audit_logs.category")}</div>
                      {row.resourceType === "user" && row.resourceId && (
                        <Link
                          href={`/dashboard/admin/users/${row.resourceId}`}
                          className="text-xs text-primary underline-offset-4 hover:underline"
                        >
                          {t("pages.dash.admin.audit.openUser")}
                        </Link>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {row.ipAddress || t("admin.userDetail.security.unknown")}
                    </TableCell>
                    <TableCell>
                      <Badge variant={severityVariant(row.severity)}>
                        {row.severity}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
