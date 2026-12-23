"use client";

import { showSimpleError, showSimpleWarning } from "@/lib/toast-notifications";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, FileText } from "lucide-react";
import SimplifiedLeaseCreation from "@/components/lease/SimplifiedLeaseCreation";
import { leaseService, LeaseResponse } from "@/lib/services/lease.service";
import { LeaseStatus } from "@/types";
import { canEditLease } from "@/components/leases/LeaseStatusBadge";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface EditLeasePageProps {
  params: Promise<{
    id: string;
  }>;
}

export default function EditLeasePage({ params }: EditLeasePageProps) {
  const { t } = useLocalizationContext();
  const router = useRouter();
  const [lease, setLease] = useState<LeaseResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [leaseId, setLeaseId] = useState<string | null>(null);
  const lastFetchedId = useRef<string | null>(null);

  useEffect(() => {
    const getParams = async () => {
      const resolvedParams = await params;
      setLeaseId(resolvedParams.id);
    };
    getParams();
  }, [params]);

  useEffect(() => {
    if (!leaseId || lastFetchedId.current === leaseId) {
      return;
    }

    lastFetchedId.current = leaseId;
    void fetchLease(leaseId);
  }, [leaseId]);

  const fetchLease = async (leaseId: string) => {
    try {
      setLoading(true);
      const leaseData = await leaseService.getLeaseById(leaseId);

      // Only a renewed lease is closed to edits — it was superseded by its
      // successor, and editing it would fork the renewal chain. Everything
      // else, including ended leases, stays open for record corrections.
      if (!canEditLease(leaseData.status)) {
        showSimpleWarning(
          "Editing Unavailable",
          `A ${leaseData.status} lease can no longer be edited. Its details are kept as a record.`
        );
        router.replace(`/dashboard/leases/${leaseId}`);
        return;
      }

      setLease(leaseData);

      // Some fields are still conditionally locked server-side. Say so up
      // front rather than letting the user discover it when saving fails.
      if (leaseData.status === LeaseStatus.ACTIVE) {
        showSimpleWarning(
          "Active Lease",
          "Property, unit and tenant are locked on an active lease. Rent and dates can still be changed until invoices are issued or paid."
        );
      } else if (
        leaseData.status === LeaseStatus.TERMINATED ||
        leaseData.status === LeaseStatus.EXPIRED
      ) {
        showSimpleWarning(
          "Editing an Ended Lease",
          "This lease has ended; edits here correct its record. Property, unit and tenant stay locked, and rent/dates stay locked if invoices were issued or paid."
        );
      }
    } catch {
      showSimpleError("Load Error", "Failed to fetch lease details");
      router.push("/dashboard/leases");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-20" />
          <div>
            <Skeleton className="h-8 w-64 mb-2" />
            <Skeleton className="h-4 w-48" />
          </div>
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!lease) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <FileText className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">{t("leases.details.notFound.title")}</h3>
          <p className="text-muted-foreground mb-4">
            {t("pages.dash.leases.id.edit.theLeaseYouReTrying")}
          </p>
          <Button onClick={() => router.push("/dashboard/leases")}>
            {t("leases.details.notFound.backButton")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("leases.actions.editLease")}</h1>
          <p className="text-sm text-muted-foreground">
            {lease.propertyId?.name
              ? t("pages.dash.leases.id.edit.updateTheLeaseAgreementFor", { name: lease.propertyId.name })
              : t("pages.dash.leases.id.edit.updateTheLeaseAgreementDetails")}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.back()}
          className="flex items-center gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("leases.details.notFound.backButton")}
        </Button>
      </div>

      <SimplifiedLeaseCreation
        mode="edit"
        leaseId={leaseId ?? undefined}
        initialLease={lease}
        onSuccess={(updatedId) => {
          const targetId = updatedId ?? lease._id ?? leaseId ?? undefined;

          if (targetId) {
            router.push(`/dashboard/leases/${targetId}`);
          } else {
            router.push("/dashboard/leases");
          }
        }}
      />
    </div>
  );
}
