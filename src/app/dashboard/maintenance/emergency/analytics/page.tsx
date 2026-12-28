"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, TrendingUp, AlertTriangle } from "lucide-react";
import { EmergencyAnalytics } from "@/components/emergency/emergency-analytics";
import { EmergencyDashboardCards } from "@/components/emergency/emergency-dashboard-cards";
import { EmergencyAlerts } from "@/components/emergency/emergency-alerts";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
export default function EmergencyAnalyticsPage() {
  const { t } = useLocalizationContext();
  const [activeTab, setActiveTab] = useState("overview");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard/maintenance/emergency">
          <Button variant="outline" size="sm">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t("maintenance.emergency.page.backButton")}
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("pages.dash.maintenance.emergency.analytics.emergencyAnalytics")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("pages.dash.maintenance.emergency.analytics.comprehensiveAnalyticsAndPerformanceMetrics")}
          </p>
        </div>
      </div>

      {/* Analytics Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-6"
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="overview" className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4" />
            {t("admin.roles.tabs.overview")}
          </TabsTrigger>
          <TabsTrigger value="alerts" className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            {t("pages.dash.maintenance.emergency.analytics.alerts")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <EmergencyDashboardCards showRefresh={true} />
          <EmergencyAnalytics timeframe={30} />
        </TabsContent>

        <TabsContent value="alerts" className="space-y-6">
          <EmergencyAlerts />
        </TabsContent>
      </Tabs>
    </div>
  );
}
