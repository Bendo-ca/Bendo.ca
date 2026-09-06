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
import { toast } from "sonner";

interface Application {
  _id: string;
  id?: string;
  status: string;
  personalInfo: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
  };
  propertyId?: {
    _id?: string;
    id?: string;
    name?: string;
    address?: any;
    city?: string;
    rentAmount?: number;
  };
  property?: {
    _id?: string;
    id?: string;
    name?: string;
    address?: any;
    city?: string;
    rentAmount?: number;
  };
  unit?: {
    unitNumber?: string;
    rentAmount?: number;
    securityDeposit?: number;
  };
  applicationFee?: {
    amount?: number;
    status?: string;
  };
  moveInDate?: string;
  leaseTermMonths?: number;
  submittedAt?: string;
  createdAt: string;
}

export default function ApplicationsPage() {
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
      setError("Failed to load applications");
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
            notes: action === "approve"
              ? `Candidature approuvée par le propriétaire ${session?.user?.name || ""}`
              : `Candidature refusée par le propriétaire ${session?.user?.name || ""}`,
          }),
        },
      );

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(errData?.error || `Erreur lors de l'action (${action})`);
      }

      toast.success(
        action === "approve"
          ? "Candidature acceptée ! Le contrat de bail et la facture ont été générés."
          : "Candidature refusée.",
      );

      // Refresh the applications list
      fetchApplications();
    } catch (err: any) {
      toast.error(err?.message || `Échec de l'opération`);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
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
          <h1 className="text-2xl font-semibold tracking-tight">Applications</h1>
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
          <h1 className="text-2xl font-semibold tracking-tight">Applications</h1>
          <p className="text-sm text-muted-foreground">
            Review and manage tenant applications
          </p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Applications
            </CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{applications.length}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <GlobalSearch
                placeholder="Rechercher par locataire, courriel..."
                onSearch={handleSearch}
                isLoading={isSearching}
                debounceDelay={300}
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="submitted">Submitted</SelectItem>
                <SelectItem value="under_review">Under Review</SelectItem>
                <SelectItem value="screening_in_progress">Screening</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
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
          <CardTitle>Applications ({applications.length})</CardTitle>
          <CardDescription>
            A list of all rental applications and their current status
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Applicant</TableHead>
                <TableHead>Property</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Rent</TableHead>
                <TableHead>Fee Status</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {applications.map((application) => {
                const prop = application.propertyId || application.property;
                const propName = prop?.name || "Logement Bendo";
                const propCity = typeof prop?.address === "object"
                  ? `${prop?.address?.city || ""}, ${prop?.address?.state || ""}`
                  : (prop?.city || prop?.address || "Montréal, QC");
                const rentVal = prop?.rentAmount || application.unit?.rentAmount || 0;
                const appId = application._id || application.id || "";
                const canAct = ["submitted", "under_review", "screening_in_progress"].includes(application.status);

                return (
                  <TableRow key={appId}>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="font-medium">
                          {application.personalInfo?.firstName}{" "}
                          {application.personalInfo?.lastName}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {application.personalInfo?.email}
                        </div>
                        {application.personalInfo?.phone && (
                          <div className="text-xs text-muted-foreground">
                            {application.personalInfo.phone}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="font-medium">{propName}</div>
                        <div className="text-sm text-muted-foreground">{propCity}</div>
                      </div>
                    </TableCell>
                    <TableCell>{getStatusBadge(application.status)}</TableCell>
                    <TableCell>
                      ${Number(rentVal).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      {application.applicationFee?.status ? (
                        <StatusBadge
                          status={application.applicationFee.status}
                          label={application.applicationFee.status.toUpperCase()}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">Sans frais</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {application.submittedAt
                        ? formatDate(application.submittedAt)
                        : application.createdAt
                          ? formatDate(application.createdAt)
                          : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {canAct && (
                          <>
                            <Button
                              size="sm"
                              className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-2.5 font-medium"
                              onClick={() => handleStatusChange(appId, "approve")}
                            >
                              <Check className="h-3.5 w-3.5 mr-1" />
                              Accepter
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-rose-600 border-rose-300 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-950/40 text-xs px-2.5 font-medium"
                              onClick={() => handleStatusChange(appId, "reject")}
                            >
                              <X className="h-3.5 w-3.5 mr-1" />
                              Refuser
                            </Button>
                          </>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem asChild>
                              <Link href={`/dashboard/applications/${appId}`}>
                                <Eye className="h-4 w-4 mr-2" />
                                Détails
                              </Link>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
