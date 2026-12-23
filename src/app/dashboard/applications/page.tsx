"use client";

import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  FileText,
  MoreHorizontal,
  Eye,
  Check,
  X,
  Clock,
  Calendar,
} from "lucide-react";
import { useSession } from "@/lib/auth-client";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { useState, useEffect, useCallback } from "react";
import { GlobalSearch } from "@/components/ui/global-search";
import { Alert, AlertDescription } from "@/components/ui/alert";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface Application {
  _id: string;
  status: string;
  personalInfo: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  propertyId: {
    _id: string;
    name: string;
    address: {
      street: string;
      city: string;
      state: string;
    };
    rentAmount: number;
  };
  applicationFee: {
    amount: number;
    status: string;
  };
  submittedAt?: string;
  createdAt: string;
}

export default function ApplicationsPage() {
  const { t, currentLocale } = useLocalizationContext();
  const { data: session } = useSession();
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Handler for debounced search from GlobalSearch component
  const handleSearch = useCallback((value: string) => {
    setIsSearching(true);
    setSearchTerm(value);
    // Trigger fetch after search term is set
    setCurrentPage(1); // Reset to first page on search
  }, []);

  useEffect(() => {
    fetchApplications();
  }, [currentPage, statusFilter, searchTerm]);

  const fetchApplications = async () => {
    try {
      // Only show main loading on initial load
      if (!searchTerm) {
        setLoading(true);
      }
      setIsSearching(true);

      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: "10",
      });

      if (statusFilter !== "all") {
        params.append("status", statusFilter);
      }

      if (searchTerm) {
        params.append("search", searchTerm);
      }

      const response = await fetch(`/api/applications?${params}`);
      if (!response.ok) {
        throw new Error("Failed to fetch applications");
      }

      const data = await response.json();
      setApplications(Array.isArray(data?.data) ? data.data : []);
      setTotalPages(data?.pagination?.totalPages ?? 1);
    } catch (err) {
      setError(t("pages.dash.applications.failedToLoadApplications"));
    } finally {
      setLoading(false);
      setIsSearching(false);
    }
  };

  const handleStatusChange = async (
    applicationId: string,
    action: "approve" | "reject",
  ) => {
    try {
      const response = await fetch(
        `/api/applications/${applicationId}/${action}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            notes: `Application ${action}d by ${session?.user?.firstName} ${session?.user?.lastName}`,
          }),
        },
      );

      if (!response.ok) {
        throw new Error(`Failed to ${action} application`);
      }

      // Refresh the applications list
      fetchApplications();
    } catch (err) {
      alert(`Failed to ${action} application`);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString(currentLocale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const getStatusBadge = (status: string) => {
    return (
      <StatusBadge
        status={status}
        label={status.replaceAll("_", " ").toUpperCase()}
      />
    );
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">{t("admin.roles.permissions.application_processing.category")}</h1>
        </div>
        <div className="animate-pulse space-y-4">
          <div className="h-32 bg-gray-200 rounded"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("admin.roles.permissions.application_processing.category")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("tenants.applications.header.subtitle")}
          </p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("pages.dash.applications.totalApplications")}
            </CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{applications.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("tenants.stats.pending.title")}
            </CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {
                applications.filter((app) =>
                  ["submitted", "under_review"].includes(app.status),
                ).length
              }
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("expenses.status.approved")}</CardTitle>
            <Check className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {applications.filter((app) => app.status === "approved").length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("calendar.filters.month")}</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {
                applications.filter((app) => {
                  const appDate = new Date(app.createdAt);
                  const now = new Date();
                  return (
                    appDate.getMonth() === now.getMonth() &&
                    appDate.getFullYear() === now.getFullYear()
                  );
                }).length
              }
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>{t("pages.dash.applications.filterApplications")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4">
            {/* Global Search Component with 300ms debounce */}
            <GlobalSearch
              placeholder={t("pages.dash.applications.searchByApplicantNameOr")}
              initialValue={searchTerm}
              debounceDelay={300}
              onSearch={handleSearch}
              isLoading={isSearching}
              className="flex-1"
              ariaLabel={t("pages.dash.applications.searchApplications")}
            />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder={t("admin.usersPage.filters.statusFilterPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("announcements.filter.status.all")}</SelectItem>
                <SelectItem value="draft">{t("announcements.status.draft")}</SelectItem>
                <SelectItem value="submitted">{t("maintenance.emergency.list.filters.submitted")}</SelectItem>
                <SelectItem value="under_review">{t("tenants.applications.status.underReview")}</SelectItem>
                <SelectItem value="screening_in_progress">{t("pages.dash.applications.screening")}</SelectItem>
                <SelectItem value="approved">{t("expenses.status.approved")}</SelectItem>
                <SelectItem value="rejected">{t("tenants.applications.filters.status.rejected")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Error Alert */}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Applications Table */}
      <Card>
        <CardHeader>
          <CardTitle>{t("tenants.applications.list.title", { count: applications.length })}</CardTitle>
          <CardDescription>
            {t("pages.dash.applications.aListOfAllRental")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("tenants.applications.table.applicant")}</TableHead>
                <TableHead>{t("admin.userDetail.properties.property")}</TableHead>
                <TableHead>{t("admin.roles.userAssignment.table.status")}</TableHead>
                <TableHead>{t("transactions.categories.rent")}</TableHead>
                <TableHead>{t("pages.dash.applications.feeStatus")}</TableHead>
                <TableHead>{t("maintenance.emergency.list.filters.submitted")}</TableHead>
                <TableHead className="text-right">{t("admin.roles.userAssignment.table.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {applications.map((application) => (
                <TableRow key={application._id}>
                  <TableCell>
                    <div className="space-y-1">
                      <div className="font-medium">
                        {application.personalInfo.firstName}{" "}
                        {application.personalInfo.lastName}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {application.personalInfo.email}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <div className="font-medium">
                        {application.propertyId.name}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {application.propertyId.address.city},{" "}
                        {application.propertyId.address.state}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{getStatusBadge(application.status)}</TableCell>
                  <TableCell>
                    ${application.propertyId.rentAmount.toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={application.applicationFee.status}
                      label={application.applicationFee.status.toUpperCase()}
                    />
                  </TableCell>
                  <TableCell>
                    {application.submittedAt
                      ? formatDate(application.submittedAt)
                      : t("pages.dash.applications.notSubmitted")}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>{t("admin.roles.userAssignment.table.actions")}</DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                          <Link
                            href={`/dashboard/applications/${application._id}`}
                          >
                            <Eye className="mr-2 h-4 w-4" />
                            {t("admin.users.viewDetails")}
                          </Link>
                        </DropdownMenuItem>
                        {[
                          "submitted",
                          "under_review",
                          "screening_in_progress",
                        ].includes(application.status) && (
                          <>
                            <DropdownMenuItem
                              onClick={() =>
                                handleStatusChange(application._id, "approve")
                              }
                            >
                              <Check className="mr-2 h-4 w-4" />
                              {t("tenants.applications.actions.approve")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                handleStatusChange(application._id, "reject")
                              }
                            >
                              <X className="mr-2 h-4 w-4" />
                              {t("tenants.applications.actions.reject")}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
