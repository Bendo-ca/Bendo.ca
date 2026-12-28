"use client";

/**
 * Alertes d'urgence : uniquement des données réelles.
 * Les trois compteurs viennent de /api/maintenance/emergency/stats et la liste de
 * /api/maintenance/emergency (urgences ouvertes depuis plus de 2 heures). Aucune valeur d'exemple.
 */

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Clock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";

interface AlertCounts {
  criticalCount: number;
  overdueEmergencies: number;
  unassignedEmergencies: number;
}

interface AlertRequest {
  _id: string;
  title: string;
  hoursSinceCreation: number;
  urgencyLevel: string;
  property?: { name?: string };
}

const TIMEFRAME_DAYS = 30;

export function EmergencyAlerts() {
  const { t } = useLocalizationContext();
  const [counts, setCounts] = useState<AlertCounts | null>(null);
  const [requests, setRequests] = useState<AlertRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [statsResponse, listResponse] = await Promise.all([
        fetch(`/api/maintenance/emergency/stats?timeframe=${TIMEFRAME_DAYS}`),
        fetch(
          "/api/maintenance/emergency?responseTime=overdue&sortBy=createdAt&sortOrder=asc&limit=10",
        ),
      ]);
      if (!statsResponse.ok || !listResponse.ok) throw new Error("request failed");
      const stats = await statsResponse.json();
      const list = await listResponse.json();
      const overview = stats?.data?.overview ?? {};
      setCounts({
        criticalCount: Number(overview.criticalCount) || 0,
        overdueEmergencies: Number(overview.overdueEmergencies) || 0,
        unassignedEmergencies: Number(overview.unassignedEmergencies) || 0,
      });
      setRequests(Array.isArray(list?.data?.requests) ? list.data.requests : []);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (failed) {
    return (
      <Card className="border-red-200">
        <CardContent className="flex flex-col items-center justify-center min-h-[200px] space-y-4">
          <AlertTriangle className="h-12 w-12 text-red-500" />
          <p className="text-muted-foreground text-center">
            {t("pages.comp.emergency.alerts.loadError")}
          </p>
          <Button onClick={() => void load()} variant="outline">
            <RefreshCw className="mr-2 h-4 w-4" />
            {t("dashboard.tenant.tryAgain")}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const cards = [
    {
      key: "critical",
      icon: <AlertTriangle className="h-5 w-5" />,
      title: t("pages.dash.maintenance.emergency.analytics.criticalAlerts"),
      value: counts?.criticalCount,
      text: t("pages.dash.maintenance.emergency.analytics.emergenciesOver4HoursOld"),
      tone: "border-red-200 bg-red-50 text-red-700",
      number: "text-red-600",
    },
    {
      key: "sla",
      icon: <Clock className="h-5 w-5" />,
      title: t("pages.dash.maintenance.emergency.analytics.slaBreaches"),
      value: counts?.overdueEmergencies,
      text: t("pages.dash.maintenance.emergency.analytics.requestsPast2HourSla"),
      tone: "border-orange-200 bg-orange-50 text-orange-700",
      number: "text-orange-600",
    },
    {
      key: "unassigned",
      icon: null,
      title: t("maintenance.emergency.list.filters.unassigned"),
      value: counts?.unassignedEmergencies,
      text: t("pages.dash.maintenance.emergency.analytics.emergenciesAwaitingAssignment"),
      tone: "border-yellow-200 bg-yellow-50 text-yellow-700",
      number: "text-yellow-600",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <Card key={card.key} className={card.tone.split(" ").slice(0, 2).join(" ")}>
            <CardHeader>
              <CardTitle className={`${card.tone.split(" ")[2]} flex items-center gap-2`}>
                {card.icon}
                {card.title}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold mb-2 ${card.number}`}>
                {loading || card.value === undefined ? "…" : card.value}
              </div>
              <p className={`text-sm ${card.tone.split(" ")[2]}`}>{card.text}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("pages.comp.emergency.alerts.listTitle")}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {t("pages.comp.emergency.alerts.listIntro")}
          </p>
        </CardHeader>
        <CardContent>
          {!loading && requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("pages.comp.emergency.alerts.empty")}
            </p>
          ) : (
            <div className="space-y-3">
              {requests.map((request) => {
                const critical = request.urgencyLevel === "critical";
                return (
                  <Link
                    key={request._id}
                    href={`/dashboard/maintenance/${request._id}`}
                    className="flex items-start gap-3 p-3 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none hover:bg-muted/40"
                  >
                    <div
                      className={`w-2 h-2 rounded-full mt-2 ${critical ? "bg-red-500" : "bg-orange-500"}`}
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">
                          {critical
                            ? t("pages.comp.emergency.alerts.typeCritical")
                            : t("pages.comp.emergency.alerts.typeSla")}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {t("pages.comp.emergency.EmergencyCard.hElapsed", {
                            value: Math.round(request.hoursSinceCreation),
                          })}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">
                        {request.title} ·{" "}
                        {request.property?.name ??
                          t("pages.comp.emergency.alerts.unknownProperty")}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
