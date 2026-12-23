"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSession } from "@/lib/auth-client";
import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { showSimpleError } from "@/lib/toast-notifications";
import DocumentManagement, {
  normalizeTenantDocument,
  TenantDocument,
} from "@/components/tenant/DocumentManagement";
import { GlobalSearch } from "@/components/ui/global-search";
import {
  ArrowLeft,
  RefreshCw,
  Filter,
  Upload,
  FileText,
  Download,
} from "lucide-react";
import Link from "next/link";
import { useAuthorization } from "@/hooks/useAuthorization";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
export default function LeaseManagementDocumentsPage() {
  const { t } = useLocalizationContext();
  const { data: session, status } = useSession();
  const { isTenant } = useAuthorization();
  const [documents, setDocuments] = useState<TenantDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // Handler for debounced search from GlobalSearch component (client-side filtering)
  const handleSearch = useCallback((value: string) => {
    setSearchTerm(value);
  }, []);

  const fetchDocuments = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch("/api/tenant/documents");
      const data = await response.json();

      if (data.success) {
        const rawDocuments = Array.isArray(data.data?.documents)
          ? data.data.documents
          : [];
        setDocuments(rawDocuments.map(normalizeTenantDocument));
      } else {
        showSimpleError("Load Error", "Failed to load documents");
      }
    } catch {
      showSimpleError("Load Error", "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }, []);

  // Every hook must run before the status-dependent early returns below.
  // Declared after them, this effect was skipped on the first ("loading")
  // render and then registered on the next one, so React saw the hook count
  // grow and crashed the page with "rendered more hooks than during the
  // previous render".
  useEffect(() => {
    if (session?.user) {
      void fetchDocuments();
    }
  }, [session, fetchDocuments]);

  // Show loading state while session is being fetched
  if (status === "loading") {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
      </div>
    );
  }


  // Only allow tenants to access this page
  if (status === "authenticated" && !isTenant) {
    redirect("/dashboard");
  }

  const filteredDocuments = documents.filter((document) => {
    const name = document.name?.toLowerCase() || "";
    const propertyName = document.propertyName?.toLowerCase() || "";
    const search = searchTerm.toLowerCase();

    const matchesSearch =
      name.includes(search) || propertyName.includes(search);

    const matchesCategory =
      categoryFilter === "all" || document.category === categoryFilter;

    return matchesSearch && matchesCategory;
  });

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const getCategoryStats = () => {
    const stats = {
      lease_agreement: 0,
      amendment: 0,
      addendum: 0,
      notice: 0,
      other: 0,
    };

    filteredDocuments.forEach((doc) => {
      if (doc.category && Object.hasOwn(stats, doc.category)) {
        stats[doc.category as keyof typeof stats]++;
      }
    });

    return stats;
  };

  const categoryStats = getCategoryStats();

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/dashboard/leases/management">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              {t("pages.dash.leases.management.documents.backToLeaseManagement")}
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {t("admin.roles.permissions.document_management.name")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t("leases.documents.table.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchDocuments}
            className="gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            {t("admin.roles.refresh")}
          </Button>
          <Button size="sm" className="gap-2">
            <Upload className="h-4 w-4" />
            {t("leases.documents.actions.uploadDocument")}
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("leases.documents.summary.totalDocuments")}
            </CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{filteredDocuments.length}</div>
            <p className="text-xs text-muted-foreground">
              {formatFileSize(
                filteredDocuments.reduce(
                  (sum, doc) => sum + (doc.fileSize ?? 0),
                  0
                )
              )}{" "}
              total
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("pages.dash.leases.management.documents.leaseAgreements")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {categoryStats.lease_agreement}
            </div>
            <p className="text-xs text-muted-foreground">{t("pages.dash.leases.management.documents.activeAgreements")}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("pages.dash.leases.management.documents.amendments")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{categoryStats.amendment}</div>
            <p className="text-xs text-muted-foreground">{t("pages.dash.leases.management.documents.contractChanges")}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("leases.documents.categories.notices")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{categoryStats.notice}</div>
            <p className="text-xs text-muted-foreground">{t("pages.dash.leases.management.documents.officialNotices")}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("pages.dash.leases.management.documents.otherDocuments")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {categoryStats.addendum + categoryStats.other}
            </div>
            <p className="text-xs text-muted-foreground">{t("pages.dash.leases.management.documents.addendumsMisc")}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="flex flex-1 items-center space-x-2">
          {/* Global Search Component with 300ms debounce (client-side filtering) */}
          <GlobalSearch
            placeholder={t("leases.documents.filters.searchPlaceholder")}
            initialValue={searchTerm}
            debounceDelay={300}
            onSearch={handleSearch}
            className="flex-1 max-w-sm"
            ariaLabel={t("leases.documents.filters.searchAriaLabel")}
          />
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder={t("expenses.table.category")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("expenses.filters.allCategories")}</SelectItem>
              <SelectItem value="lease_agreement">{t("pages.dash.leases.management.documents.leaseAgreements")}</SelectItem>
              <SelectItem value="amendment">{t("pages.dash.leases.management.documents.amendments")}</SelectItem>
              <SelectItem value="addendum">{t("pages.dash.leases.management.documents.addendums")}</SelectItem>
              <SelectItem value="notice">{t("leases.documents.categories.notices")}</SelectItem>
              <SelectItem value="other">{t("calendar.platform.other")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Documents Management Component */}
      {loading ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("pages.dash.leases.management.documents.loadingDocuments")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 bg-muted rounded animate-pulse" />
              ))}
            </div>
          </CardContent>
        </Card>
      ) : (
        <DocumentManagement documents={filteredDocuments} />
      )}
    </div>
  );
}
