"use client";

import { useEffect, useState } from "react";
import { Check, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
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
import { useMarketplaceEnabled } from "@/hooks/useMarketplaceEnabled";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
type PendingAccount = {
  _id: string;
  firstName?: string;
  lastName?: string;
  email: string;
  phone?: string;
  createdAt?: string;
};

type PendingProperty = {
  _id: string;
  name: string;
  type?: string;
  description?: string;
  address?: { street?: string; city?: string; state?: string; zipCode?: string };
  units?: Array<{
    unitNumber?: string;
    rentAmount?: number;
    bedrooms?: number;
    bathrooms?: number;
    squareFootage?: number;
    images?: string[];
  }>;
  images?: string[];
  amenities?: Array<{ name?: string }>;
  ownerId?: { firstName?: string; lastName?: string; email?: string } | null;
  createdAt?: string;
};

type Queue = { accounts: PendingAccount[]; properties: PendingProperty[] };

const money = (value?: number) =>
  typeof value === "number"
    ? new Intl.NumberFormat("en-CA", {
        style: "currency",
        currency: "CAD",
        maximumFractionDigits: 0,
      }).format(value)
    : "—";

export default function ApprovalsPage() {
  const { t } = useLocalizationContext();
  // Sans vitrine publique, les propriétés n'ont pas à être approuvées : seule la file des comptes reste.
  const marketplace = useMarketplaceEnabled();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/approvals", { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok || !payload.success) {
          throw new Error(payload.error || "Failed to load approvals");
        }
        if (!cancelled) {
          setQueue({
            accounts: payload.data.accounts ?? [],
            properties: payload.data.properties ?? [],
          });
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(
            error instanceof Error ? error.message : "Failed to load approvals",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refresh = () => {
    setLoading(true);
    setReloadToken((token) => token + 1);
  };

  const decide = async (
    kind: "account" | "property",
    id: string,
    decision: "approved" | "rejected",
  ) => {
    const key = `${kind}:${id}:${decision}`;
    setBusy(key);
    try {
      const url =
        kind === "account"
          ? `/api/users/${id}/approval`
          : `/api/properties/${id}/approval`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || "Failed to save the decision");
      }
      toast.success(payload.message || "Decision saved");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save the decision");
    } finally {
      setBusy(null);
    }
  };

  const total = (queue?.accounts.length ?? 0) + (queue?.properties.length ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("pages.dash.admin.approvals.approvals")}</h1>
          <p className="text-sm text-muted-foreground">
            {marketplace
              ? t("pages.dash.admin.approvals.newOwnerAccountsCannotSign")
              : t("pages.dash.admin.approvals.newOwnerAccountsCannotSign2")}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          {t("admin.roles.refresh")}
        </Button>
      </div>

      {loading && !queue ? (
        <Skeleton className="h-40" />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {t("pages.dash.admin.approvals.ownerAccounts")}
                <Badge variant="secondary">{queue?.accounts.length ?? 0}</Badge>
              </CardTitle>
              <CardDescription>
                {t("pages.dash.admin.approvals.peopleWhoCreatedAnOwner")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {queue?.accounts.length ? (
                queue.accounts.map((account) => (
                  <div
                    key={account._id}
                    className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="text-sm">
                      <p className="font-medium">
                        {`${account.firstName ?? ""} ${account.lastName ?? ""}`.trim() ||
                          account.email}
                      </p>
                      <p className="text-muted-foreground">
                        {account.email}
                        {account.phone ? ` — ${account.phone}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={busy !== null}
                        onClick={() => decide("account", account._id, "approved")}
                      >
                        <Check className="mr-2 h-4 w-4" />
                        {t("tenants.applications.actions.approve")}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busy !== null}
                        onClick={() => decide("account", account._id, "rejected")}
                      >
                        <X className="mr-2 h-4 w-4" />
                        {t("tenants.applications.actions.reject")}
                      </Button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">{t("pages.dash.admin.approvals.noAccountIsWaiting")}</p>
              )}
            </CardContent>
          </Card>

          {marketplace && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {t("admin.stats.properties")}
                <Badge variant="secondary">{queue?.properties.length ?? 0}</Badge>
              </CardTitle>
              <CardDescription>
                {t("pages.dash.admin.approvals.listingsSubmittedByOwnersApproving")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {queue?.properties.length ? (
                queue.properties.map((property) => {
                  const units = property.units ?? [];
                  const photos = [
                    ...(property.images ?? []),
                    ...units.flatMap((unit) => unit.images ?? []),
                  ];
                  const owner = property.ownerId;
                  const address = [
                    property.address?.street,
                    property.address?.city,
                    property.address?.state,
                    property.address?.zipCode,
                  ]
                    .filter(Boolean)
                    .join(", ");
                  return (
                    <div key={property._id} className="space-y-3 rounded-lg border p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="text-sm">
                          <p className="text-base font-medium">{property.name}</p>
                          <p className="text-muted-foreground">{address}</p>
                          <p className="text-muted-foreground">
                            {t("pages.dash.admin.approvals.owner")}
                            {owner
                              ? `${`${owner.firstName ?? ""} ${owner.lastName ?? ""}`.trim()} — ${owner.email ?? ""}`
                              : "—"}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            disabled={busy !== null}
                            onClick={() => decide("property", property._id, "approved")}
                          >
                            <Check className="mr-2 h-4 w-4" />
                            {t("pages.dash.admin.approvals.approveAndPublish")}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={busy !== null}
                            onClick={() => decide("property", property._id, "rejected")}
                          >
                            <X className="mr-2 h-4 w-4" />
                            {t("tenants.applications.actions.reject")}
                          </Button>
                        </div>
                      </div>

                      {property.description ? (
                        <p className="text-sm">{property.description}</p>
                      ) : null}

                      <div className="grid gap-2 text-sm sm:grid-cols-2">
                        {units.map((unit, index) => (
                          <div key={unit.unitNumber ?? index} className="rounded-md bg-muted/50 p-3">
                            <p className="font-medium">{t("pages.dash.admin.approvals.unit", { value: unit.unitNumber ?? index + 1 })}</p>
                            <p className="text-muted-foreground">
                              {t("pages.dash.admin.approvals.unitSummary", { rent: money(unit.rentAmount), bd: unit.bedrooms ?? "?", ba: unit.bathrooms ?? "?" })}
                              {unit.squareFootage ? t("pages.dash.admin.approvals.unitSqft", { value: unit.squareFootage }) : ""}
                            </p>
                          </div>
                        ))}
                      </div>

                      {property.amenities?.length ? (
                        <p className="text-sm text-muted-foreground">
                          {t("pages.dash.admin.approvals.amenities")}
                          {property.amenities.map((a) => a.name).filter(Boolean).join(", ")}
                        </p>
                      ) : null}

                      {photos.length ? (
                        <div className="flex flex-wrap gap-2">
                          {photos.slice(0, 8).map((src, index) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              key={`${src}-${index}`}
                              src={src}
                              alt={t("pages.dash.admin.approvals.photo", { name: property.name, value: index + 1 })}
                              className="h-20 w-28 rounded-md border object-cover"
                            />
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">{t("pages.dash.admin.approvals.noPhoto")}</p>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-muted-foreground">{t("pages.dash.admin.approvals.noPropertyIsWaiting")}</p>
              )}
            </CardContent>
          </Card>
          )}

          {total === 0 && !loading ? (
            <p className="text-center text-sm text-muted-foreground">
              {t("pages.dash.admin.approvals.nothingToApproveRightNow")}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
