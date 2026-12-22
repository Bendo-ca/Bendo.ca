"use client";

import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  FileText,
  Mail,
  MapPin,
  Phone,
  User,
  X,
  Building2,
  Briefcase,
  CalendarClock,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { useSession } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";

interface ApplicationDetails {
  _id: string;
  status: string;
  /** Present on applications filed through the public checkout. */
  referenceNumber?: string;
  source?: string;
  unitId?: string;
  submittedAt?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  /** The property owner decides first; the administrator's decision follows. */
  ownerDecision?: { status?: "pending" | "approved" | "rejected"; notes?: string };
  /** The lease the applicant asked for. Absent on pre-checkout applications. */
  leaseTerms?: {
    moveInDate?: string;
    termMonths?: number;
    endDate?: string;
    occupants?: { adults?: number; children?: number; pets?: number };
    petDetails?: string;
    vehicles?: string;
  };
  /** What was quoted at submit time — a snapshot, not today's rent. */
  pricing?: {
    rentAmount?: number;
    securityDeposit?: number;
    proratedFirstMonthRent?: number;
    petDeposit?: number;
    applicationFee?: number;
    dueAtSigning?: number;
  };
  screening?: {
    consentedAt?: string;
    annualIncome?: number;
    rentToIncomeRatio?: number;
    meetsIncomeRequirement?: boolean;
    netMonthlyIncome?: number;
    monthlyDebt?: number;
    monthlyBuildingFees?: number;
    paymentReliabilityEvidence?: string;
    projectedMonthlyHousingCost?: number;
    projectedDebtToIncomeRatio?: number;
    affordabilityBand?: "lower" | "moderate" | "higher";
    buildingRulesAccepted?: boolean;
    privacyAcknowledgedAt?: string;
  };
  personalInfo?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    dateOfBirth?: string;
  };
  employmentInfo?: {
    employer?: string;
    position?: string;
    income?: number;
    startDate?: string;
    employerContact?: string;
  };
  emergencyContacts?: Array<{
    name?: string;
    relationship?: string;
    phone?: string;
    email?: string;
  }>;
  previousAddresses?: Array<{
    address?: string;
    landlordName?: string;
    landlordContact?: string;
    moveInDate?: string;
    moveOutDate?: string;
    reasonForLeaving?: string;
  }>;
  documents?: Array<{
    type?: string;
    fileName?: string;
    fileUrl?: string;
    uploadedAt?: string;
    verified?: boolean;
  }>;
  additionalInfo?: {
    pets?: string;
    vehicles?: string;
    reasonForMoving?: string;
    additionalNotes?: string;
  };
  applicationFee?: {
    amount?: number;
    status?: string;
    paymentMethod?: string;
    paidAt?: string;
  };
  propertyId?: {
    _id?: string;
    name?: string;
    type?: string;
    rentAmount?: number;
    securityDeposit?: number;
    address?: {
      street?: string;
      city?: string;
      state?: string;
      zipCode?: string;
      country?: string;
    };
  };
  applicantId?: {
    _id?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
  };
  reviewedBy?: {
    _id?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
  };
  createdAt?: string;
}

function formatStatusLabel(status?: string) {
  if (!status) return "Unknown";
  return status
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

type PropertyAddress = NonNullable<
  NonNullable<ApplicationDetails["propertyId"]>["address"]
>;

/** "2 adults, 1 child, 1 pet" — the household the applicant described. */
function formatOccupants(
  occupants?: NonNullable<ApplicationDetails["leaseTerms"]>["occupants"]
) {
  if (!occupants) return "Not specified";

  const { adults = 0, children = 0, pets = 0 } = occupants;
  const parts = [`${adults} ${adults === 1 ? "adult" : "adults"}`];
  if (children > 0) {
    parts.push(`${children} ${children === 1 ? "child" : "children"}`);
  }
  if (pets > 0) parts.push(`${pets} ${pets === 1 ? "pet" : "pets"}`);
  return parts.join(", ");
}

function formatAddress(address?: PropertyAddress) {
  if (!address) return "Not available";
  const parts = [
    address.street,
    address.city,
    address.state,
    address.zipCode,
    address.country,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "Not available";
}

export default function ApplicationDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { data: session } = useSession();
  const { formatCurrency, formatDate } = useLocalizationContext();
  const applicationId = params.id as string;

  const [application, setApplication] = useState<ApplicationDetails | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<
    "approve" | "reject" | "owner-approved" | "owner-rejected" | null
  >(null);

  const isStaff = useMemo(() => {
    const role = String(session?.user?.role || "").toLowerCase();
    return role !== "tenant";
  }, [session?.user?.role]);

  const isAdmin = useMemo(
    () => String(session?.user?.role || "").toLowerCase() === "admin",
    [session?.user?.role],
  );

  const isOpen = useMemo(() => {
    const status = (application?.status || "").toLowerCase();
    return (status === "submitted" || status === "under_review") && !!application;
  }, [application]);

  // The administrator takes the final decision...
  const canProcess = isStaff && isAdmin && isOpen;
  // ...after the property owner has taken theirs.
  const ownerDecisionStatus = application?.ownerDecision?.status;
  const canDecideAsOwner =
    isStaff &&
    !isAdmin &&
    isOpen &&
    (!ownerDecisionStatus || ownerDecisionStatus === "pending");

  const fetchApplication = useCallback(async () => {
    if (!applicationId) return;
    try {
      setLoading(true);
      const response = await fetch(`/api/applications/${applicationId}`);
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        throw new Error(payload.error || "Failed to load application");
      }

      setApplication(payload.data?.application || null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load application";
      toast.error(message);
      router.push("/dashboard/tenants/applications");
    } finally {
      setLoading(false);
    }
  }, [applicationId, router]);

  useEffect(() => {
    fetchApplication();
  }, [fetchApplication]);

  const handleStatusChange = useCallback(
    async (action: "approve" | "reject") => {
      if (!application) return;
      try {
        setActionLoading(action);
        const response = await fetch(
          `/api/applications/${application._id}/${action}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              notes: `Application ${action}d by ${session?.user?.name || "Staff"}`,
            }),
          },
        );
        const payload = await response.json();

        if (!response.ok || !payload.success) {
          throw new Error(payload.error || `Failed to ${action} application`);
        }

        // Approving an application filed through the public checkout also
        // drafts its lease, and can decline to when the unit has since been
        // taken. The server says which happened — echoing a fixed "approved
        // successfully" would hide a lease the reviewer now has to create by
        // hand.
        if (payload.data?.leaseWarning) {
          toast.warning(payload.message || `Application ${action}d`);
        } else {
          toast.success(payload.message || `Application ${action}d successfully`);
        }
        fetchApplication();
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : `Failed to ${action} application`;
        toast.error(message);
      } finally {
        setActionLoading(null);
      }
    },
    [application, fetchApplication, session?.user?.name],
  );

  const handleOwnerDecision = async (decision: "approved" | "rejected") => {
    if (!application) return;
    try {
      setActionLoading(decision === "approved" ? "owner-approved" : "owner-rejected");
      const response = await fetch(
        `/api/applications/${application._id}/owner-decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        },
      );
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || "Failed to record your decision");
      }
      toast.success(payload.message || "Decision recorded");
      fetchApplication();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to record your decision",
      );
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-48" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!application) {
    return (
      <div className="rounded-lg bg-card p-12 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
        <FileText className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
        <h3 className="mb-2 text-lg font-semibold">Application not found</h3>
        <p className="mb-4 text-muted-foreground">
          The requested application is unavailable.
        </p>
        <Button onClick={() => router.push("/dashboard/tenants/applications")}>
          Back to Applications
        </Button>
      </div>
    );
  }

  const applicantName =
    [
      application.personalInfo?.firstName || application.applicantId?.firstName,
      application.personalInfo?.lastName || application.applicantId?.lastName,
    ]
      .filter(Boolean)
      .join(" ") || "Unknown Applicant";

  const applicantEmail =
    application.personalInfo?.email ||
    application.applicantId?.email ||
    "Not available";

  const applicantPhone =
    application.personalInfo?.phone ||
    application.applicantId?.phone ||
    "Not available";

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Application Details
            </h1>
            <StatusBadge
              status={application.status}
              label={formatStatusLabel(application.status)}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            {/* The reference is what the applicant quotes on the phone; the
                raw id only matters to whoever is reading a log. */}
            {application.referenceNumber
              ? `Reference: ${application.referenceNumber}`
              : `ID: ${application._id}`}
          </p>
          {isStaff && ownerDecisionStatus && ownerDecisionStatus !== "pending" && (
            <p className="text-sm text-muted-foreground">
              Owner decision:{" "}
              <span className="font-medium">
                {ownerDecisionStatus === "approved" ? "approved" : "declined"}
              </span>
              {isAdmin && isOpen && ownerDecisionStatus === "approved"
                ? " — waiting for your final decision"
                : ""}
            </p>
          )}
          {isStaff && isAdmin && isOpen && !ownerDecisionStatus && (
            <p className="text-sm text-muted-foreground">
              Owner decision: pending (not needed when you own the property)
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {canDecideAsOwner && (
            <>
              <Button
                size="sm"
                onClick={() => handleOwnerDecision("approved")}
                disabled={actionLoading !== null}
              >
                <Check className="mr-2 h-4 w-4" />
                {actionLoading === "owner-approved"
                  ? "Saving..."
                  : "Approve as owner"}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => handleOwnerDecision("rejected")}
                disabled={actionLoading !== null}
              >
                <X className="mr-2 h-4 w-4" />
                {actionLoading === "owner-rejected"
                  ? "Saving..."
                  : "Decline as owner"}
              </Button>
            </>
          )}
          {canProcess && (
            <>
              <Button
                size="sm"
                onClick={() => handleStatusChange("approve")}
                disabled={actionLoading !== null}
              >
                <Check className="mr-2 h-4 w-4" />
                {actionLoading === "approve" ? "Approving..." : "Approve"}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => handleStatusChange("reject")}
                disabled={actionLoading !== null}
              >
                <X className="mr-2 h-4 w-4" />
                {actionLoading === "reject" ? "Rejecting..." : "Reject"}
              </Button>
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/dashboard/tenants/applications")}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Submitted</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <span>
                {application.submittedAt
                  ? formatDate(application.submittedAt)
                  : "Not submitted"}
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Application Fee
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="text-lg font-semibold">
              {formatCurrency(application.applicationFee?.amount || 0)}
            </p>
            <Badge variant="outline" className="capitalize">
              {application.applicationFee?.status || "pending"}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Reviewed</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span>
                {application.reviewedAt
                  ? formatDate(application.reviewedAt)
                  : "Not reviewed"}
              </span>
            </div>
            <p className="text-muted-foreground">
              {application.reviewedBy
                ? `${application.reviewedBy.firstName || ""} ${application.reviewedBy.lastName || ""}`.trim()
                : "No reviewer"}
            </p>
          </CardContent>
        </Card>
      </div>

      {application.screening?.projectedDebtToIncomeRatio !== undefined && (
        <Card className="border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" />Affordability summary</CardTitle>
            <p className="text-sm text-muted-foreground">A transparent budget scenario for review — not an automated decision or tenant ranking.</p>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
            <SummaryMetric label="Gross annual income" value={formatCurrency(application.screening.annualIncome || 0)} />
            <SummaryMetric label="Net monthly income" value={formatCurrency(application.screening.netMonthlyIncome || 0)} />
            <SummaryMetric label="Approx. monthly debt" value={formatCurrency(application.screening.monthlyDebt || 0)} />
            <SummaryMetric label="Projected housing cost" value={formatCurrency(application.screening.projectedMonthlyHousingCost || 0)} />
            <SummaryMetric label="Debt-to-income" value={`${Math.round(application.screening.projectedDebtToIncomeRatio * 100)}%`} detail={`${application.screening.affordabilityBand || "review"} pressure band`} />
          </CardContent>
          <CardContent className="pt-0 text-sm text-muted-foreground">Scenario includes a 5% rent buffer and the applicant&apos;s declared building fees. Evidence selected: {application.screening.paymentReliabilityEvidence?.replaceAll("_", " ") || "not specified"}. Review alongside references, consent, and applicable housing-law requirements.</CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Applicant
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-muted-foreground">Name</p>
              <p className="font-medium">{applicantName}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Email</p>
              <p className="font-medium flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                {applicantEmail}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Phone</p>
              <p className="font-medium flex items-center gap-2">
                <Phone className="h-4 w-4 text-muted-foreground" />
                {applicantPhone}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              Property
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-muted-foreground">Name</p>
              <p className="font-medium">
                {application.propertyId?.name || "Not available"}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Address</p>
              <p className="font-medium flex items-start gap-2">
                <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                <span>{formatAddress(application.propertyId?.address)}</span>
              </p>
            </div>
            {/* Rent and deposit live on the UNIT, so the property-level
                figures are 0 for anything in the unified property-unit model.
                The application's own snapshot is the real number for the home
                being applied for; the property fields only stand in for older
                applications that never captured one. */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-muted-foreground">Rent</p>
                <p className="font-medium">
                  {formatCurrency(
                    application.pricing?.rentAmount ||
                      application.propertyId?.rentAmount ||
                      0
                  )}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Security Deposit</p>
                <p className="font-medium">
                  {formatCurrency(
                    application.pricing?.securityDeposit ||
                      application.propertyId?.securityDeposit ||
                      0
                  )}
                </p>
              </div>
            </div>
            {application.propertyId?._id && (
              <Button variant="outline" size="sm" asChild>
                <Link
                  href={`/dashboard/properties/${application.propertyId._id}`}
                >
                  View Property
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Everything below only exists on an application filed through the
          public checkout. A staff-entered one has no requested lease, so the
          block is absent rather than rendered full of dashes. */}
      {application.leaseTerms && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5" />
                Requested lease
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-muted-foreground">Move-in</p>
                  <p className="font-medium">
                    {application.leaseTerms.moveInDate
                      ? formatDate(application.leaseTerms.moveInDate)
                      : "Not specified"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Term</p>
                  <p className="font-medium">
                    {application.leaseTerms.termMonths
                      ? `${application.leaseTerms.termMonths} months`
                      : "Not specified"}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-muted-foreground">Lease ends</p>
                <p className="font-medium">
                  {application.leaseTerms.endDate
                    ? formatDate(application.leaseTerms.endDate)
                    : "Not specified"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Occupants</p>
                <p className="font-medium">
                  {formatOccupants(application.leaseTerms.occupants)}
                </p>
              </div>
              {application.leaseTerms.petDetails && (
                <div>
                  <p className="text-muted-foreground">Pets</p>
                  <p className="font-medium whitespace-pre-line">
                    {application.leaseTerms.petDetails}
                  </p>
                </div>
              )}
              {application.leaseTerms.vehicles && (
                <div>
                  <p className="text-muted-foreground">Vehicles</p>
                  <p className="font-medium whitespace-pre-line">
                    {application.leaseTerms.vehicles}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-5 w-5" />
                Quoted at submission
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-muted-foreground">Rent</p>
                  <p className="font-medium">
                    {formatCurrency(application.pricing?.rentAmount || 0)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">First month</p>
                  <p className="font-medium">
                    {formatCurrency(
                      application.pricing?.proratedFirstMonthRent || 0
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Security deposit</p>
                  <p className="font-medium">
                    {formatCurrency(application.pricing?.securityDeposit || 0)}
                  </p>
                </div>
                {(application.pricing?.petDeposit ?? 0) > 0 && (
                  <div>
                    <p className="text-muted-foreground">Pet deposit</p>
                    <p className="font-medium">
                      {formatCurrency(application.pricing!.petDeposit!)}
                    </p>
                  </div>
                )}
              </div>

              <Separator />

              <div className="flex items-baseline justify-between">
                <p className="text-muted-foreground">Due at signing</p>
                <p className="text-lg font-semibold">
                  {formatCurrency(application.pricing?.dueAtSigning || 0)}
                </p>
              </div>

              {application.screening && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-muted-foreground">Annual income</p>
                      <p className="font-medium">
                        {application.screening.annualIncome
                          ? formatCurrency(application.screening.annualIncome)
                          : "Not provided"}
                      </p>
                    </div>
                    {/* The 3x-rent guideline, decided at submission against the
                        rent quoted then — not recomputed here, where today's
                        rent could quietly change a past verdict. */}
                    {application.screening.rentToIncomeRatio ? (
                      <Badge
                        variant={
                          application.screening.meetsIncomeRequirement
                            ? "outline"
                            : "destructive"
                        }
                      >
                        {application.screening.rentToIncomeRatio}x rent —{" "}
                        {application.screening.meetsIncomeRequirement
                          ? "meets the 3x guideline"
                          : "below the 3x guideline"}
                      </Badge>
                    ) : null}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Briefcase className="h-5 w-5" />
            Employment
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 text-sm">
          <div>
            <p className="text-muted-foreground">Employer</p>
            <p className="font-medium">
              {application.employmentInfo?.employer || "Not provided"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Position</p>
            <p className="font-medium">
              {application.employmentInfo?.position || "Not provided"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Income</p>
            <p className="font-medium">
              {application.employmentInfo?.income
                ? formatCurrency(application.employmentInfo.income)
                : "Not provided"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Start Date</p>
            <p className="font-medium">
              {application.employmentInfo?.startDate
                ? formatDate(application.employmentInfo.startDate)
                : "Not provided"}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Emergency Contacts</CardTitle>
        </CardHeader>
        <CardContent>
          {!application.emergencyContacts?.length ? (
            <p className="text-sm text-muted-foreground">
              No emergency contacts.
            </p>
          ) : (
            <div className="space-y-3">
              {application.emergencyContacts.map((contact, index) => (
                <div key={`${contact.name || "contact"}-${index}`}>
                  <div className="grid gap-2 md:grid-cols-2 text-sm">
                    <p>
                      <span className="text-muted-foreground">Name: </span>
                      <span className="font-medium">
                        {contact.name || "Not provided"}
                      </span>
                    </p>
                    <p>
                      <span className="text-muted-foreground">
                        Relationship:{" "}
                      </span>
                      <span className="font-medium">
                        {contact.relationship || "Not provided"}
                      </span>
                    </p>
                    <p>
                      <span className="text-muted-foreground">Phone: </span>
                      <span className="font-medium">
                        {contact.phone || "Not provided"}
                      </span>
                    </p>
                    <p>
                      <span className="text-muted-foreground">Email: </span>
                      <span className="font-medium">
                        {contact.email || "Not provided"}
                      </span>
                    </p>
                  </div>
                  {index < (application.emergencyContacts?.length || 0) - 1 && (
                    <Separator className="mt-3" />
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Documents</CardTitle>
        </CardHeader>
        <CardContent>
          {!application.documents?.length ? (
            <p className="text-sm text-muted-foreground">
              No documents uploaded.
            </p>
          ) : (
            <div className="space-y-2">
              {application.documents.map((doc, index) => (
                <div
                  key={`${doc.fileName || "document"}-${index}`}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-md p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none"
                >
                  <div className="text-sm">
                    <p className="font-medium">
                      {doc.fileName || "Unnamed file"}
                    </p>
                    <p className="text-muted-foreground capitalize">
                      {(doc.type || "other").replace("_", " ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={doc.verified ? "default" : "outline"}>
                      {doc.verified ? "Verified" : "Pending"}
                    </Badge>
                    {doc.fileUrl && (
                      <Button variant="outline" size="sm" asChild>
                        <a href={doc.fileUrl} target="_blank" rel="noreferrer">
                          Open
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {(application.additionalInfo?.pets ||
        application.additionalInfo?.vehicles ||
        application.additionalInfo?.reasonForMoving ||
        application.additionalInfo?.additionalNotes ||
        application.reviewNotes) && (
        <Card>
          <CardHeader>
            <CardTitle>Additional Notes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {application.additionalInfo?.pets && (
              <p>
                <span className="text-muted-foreground">Pets: </span>
                <span className="font-medium">
                  {application.additionalInfo.pets}
                </span>
              </p>
            )}
            {application.additionalInfo?.vehicles && (
              <p>
                <span className="text-muted-foreground">Vehicles: </span>
                <span className="font-medium">
                  {application.additionalInfo.vehicles}
                </span>
              </p>
            )}
            {application.additionalInfo?.reasonForMoving && (
              <p>
                <span className="text-muted-foreground">
                  Reason for moving:{" "}
                </span>
                <span className="font-medium">
                  {application.additionalInfo.reasonForMoving}
                </span>
              </p>
            )}
            {application.additionalInfo?.additionalNotes && (
              <p>
                <span className="text-muted-foreground">Applicant notes: </span>
                <span className="font-medium">
                  {application.additionalInfo.additionalNotes}
                </span>
              </p>
            )}
            {application.reviewNotes && (
              <p>
                <span className="text-muted-foreground">Review notes: </span>
                <span className="font-medium">{application.reviewNotes}</span>
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SummaryMetric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <div><p className="text-muted-foreground">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p>{detail ? <p className="mt-1 capitalize text-xs text-muted-foreground">{detail}</p> : null}</div>;
}
