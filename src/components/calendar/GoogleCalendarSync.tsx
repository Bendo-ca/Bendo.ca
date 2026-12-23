"use client";

import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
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
  RefreshCw,
  Calendar,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Download,
  Upload,
  Link,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface GoogleCalendarSyncProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSyncComplete: () => void;
}

interface SyncStatus {
  connected: boolean;
  lastSync: Date | null;
  syncEnabled: boolean;
  calendars: GoogleCalendar[];
  selectedCalendarId: string | null;
  syncDirection: "import" | "export" | "bidirectional";
}

interface GoogleCalendar {
  id: string;
  name: string;
  description?: string;
  primary: boolean;
  accessRole: string;
}

export function GoogleCalendarSync({
  open,
  onOpenChange,
  onSyncComplete,
}: GoogleCalendarSyncProps) {
  const { t } = useLocalizationContext();
  const [loading, setLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    connected: false,
    lastSync: null,
    syncEnabled: false,
    calendars: [],
    selectedCalendarId: null,
    syncDirection: "bidirectional",
  });

  // Load sync status on component mount
  useEffect(() => {
    if (open) {
      loadSyncStatus();
    }
  }, [open]);

  const loadSyncStatus = async () => {
    try {
      const response = await fetch("/api/calendar/google/status");
      if (response.ok) {
        const data = await response.json();
        setSyncStatus(data);
      }
    } catch (error) {
      console.error("Failed to load sync status:", error);
    }
  };

  const handleConnect = async () => {
    setLoading(true);
    try {
      // Redirect to Google OAuth
      const response = await fetch("/api/calendar/google/auth", {
        method: "POST",
      });

      const data = await response.json();

      if (response.ok && data?.success && data?.data?.authUrl) {
        window.location.href = data.data.authUrl;
      } else {
        // Handle specific error cases
        if (response.status === 503) {
          toast.error(
            t("pages.comp.calendar.GoogleCalendarSync.googleCalendarIntegrationIsNot"),
          );
        } else {
          toast.error(
            data?.message || "Failed to initiate Google authentication",
          );
        }
        throw new Error(
          data?.message || "Failed to initiate Google authentication",
        );
      }
    } catch (error) {
      console.error("Failed to connect to Google Calendar:", error);
      const errorMessage = error instanceof Error ? error.message : "";
      if (
        !errorMessage.includes("Google Calendar integration is not configured")
      ) {
        toast.error(t("pages.comp.calendar.GoogleCalendarSync.failedToConnectToGoogle"));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/calendar/google/disconnect", {
        method: "POST",
      });

      if (response.ok) {
        setSyncStatus({
          connected: false,
          lastSync: null,
          syncEnabled: false,
          calendars: [],
          selectedCalendarId: null,
          syncDirection: "bidirectional",
        });
        toast.success(t("pages.comp.calendar.GoogleCalendarSync.disconnectedFromGoogleCalendar"));
      } else {
        throw new Error("Failed to disconnect");
      }
    } catch (error) {
      console.error("Failed to disconnect:", error);
      toast.error(t("pages.comp.calendar.GoogleCalendarSync.failedToDisconnectFromGoogle"));
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async (
    direction: "import" | "export" | "bidirectional",
  ) => {
    if (!syncStatus.selectedCalendarId) {
      toast.error(t("pages.comp.calendar.GoogleCalendarSync.pleaseSelectACalendarFirst"));
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/calendar/google/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          calendarId: syncStatus.selectedCalendarId,
          direction,
        }),
      });

      if (response.ok) {
        const result = await response.json();
        toast.success(
          t("pages.comp.calendar.GoogleCalendarSync.syncCompletedImportedExported", { value: result?.imported ?? 0, value2: result?.exported ?? 0 }),
        );
        setSyncStatus((prev) => ({ ...prev, lastSync: new Date() }));
        onSyncComplete();
      } else {
        throw new Error("Sync failed");
      }
    } catch (error) {
      console.error("Sync failed:", error);
      toast.error(t("pages.comp.calendar.GoogleCalendarSync.failedToSyncWithGoogle"));
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAutoSync = async (enabled: boolean) => {
    try {
      const response = await fetch("/api/calendar/google/auto-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });

      if (response.ok) {
        setSyncStatus((prev) => ({ ...prev, syncEnabled: enabled }));
        toast.success(`Auto-sync ${enabled ? "enabled" : "disabled"}`);
      } else {
        throw new Error("Failed to update auto-sync setting");
      }
    } catch (error) {
      console.error("Failed to toggle auto-sync:", error);
      toast.error(t("pages.comp.calendar.GoogleCalendarSync.failedToUpdateAutoSync"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            {t("pages.comp.calendar.GoogleCalendarSync.googleCalendarIntegration")}
          </DialogTitle>
          <DialogDescription>
            {t("pages.comp.calendar.GoogleCalendarSync.syncYourBendoEventsWith")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Connection Status */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Link className="h-4 w-4" />
                {t("pages.comp.calendar.GoogleCalendarSync.connectionStatus")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {syncStatus.connected ? (
                    <>
                      <CheckCircle className="h-5 w-5 text-green-500" />
                      <span className="font-medium">
                        {t("pages.comp.calendar.GoogleCalendarSync.connectedToGoogleCalendar")}
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-5 w-5 text-red-500" />
                      <span className="font-medium">{t("pages.comp.calendar.GoogleCalendarSync.notConnected")}</span>
                    </>
                  )}
                </div>

                {syncStatus.connected ? (
                  <Button
                    variant="outline"
                    onClick={handleDisconnect}
                    disabled={loading}
                  >
                    <Unlink className="h-4 w-4 mr-2" />
                    {t("pages.comp.calendar.GoogleCalendarSync.disconnect")}
                  </Button>
                ) : (
                  <Button onClick={handleConnect} disabled={loading}>
                    <Link className="h-4 w-4 mr-2" />
                    {t("pages.comp.calendar.GoogleCalendarSync.connectToGoogle")}
                  </Button>
                )}
              </div>

              {syncStatus.lastSync && (
                <p className="text-sm text-muted-foreground mt-2">
                  {t("pages.comp.calendar.GoogleCalendarSync.lastSync", { value: syncStatus.lastSync.toLocaleString() })}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Calendar Selection */}
          {syncStatus.connected && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">{t("pages.comp.calendar.GoogleCalendarSync.calendarSelection")}</CardTitle>
                <CardDescription>
                  {t("pages.comp.calendar.GoogleCalendarSync.chooseWhichGoogleCalendarTo")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="calendar-select">{t("pages.comp.calendar.GoogleCalendarSync.selectCalendar")}</Label>
                  <Select
                    value={syncStatus.selectedCalendarId ?? ""}
                    onValueChange={(value) =>
                      setSyncStatus((prev) => ({
                        ...prev,
                        selectedCalendarId: value,
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("pages.comp.calendar.GoogleCalendarSync.chooseACalendar")} />
                    </SelectTrigger>
                    <SelectContent>
                      {syncStatus.calendars.map((calendar) => (
                        <SelectItem key={calendar.id} value={calendar.id}>
                          <div className="flex items-center gap-2">
                            {calendar.name}
                            {calendar.primary && (
                              <Badge variant="secondary" className="text-xs">
                                {t("settings.display.branding.colors.previewPrimary")}
                              </Badge>
                            )}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="sync-direction">{t("pages.comp.calendar.GoogleCalendarSync.syncDirection")}</Label>
                  <Select
                    value={syncStatus.syncDirection}
                    onValueChange={(value: any) =>
                      setSyncStatus((prev) => ({
                        ...prev,
                        syncDirection: value,
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="import">
                        {t("pages.comp.calendar.GoogleCalendarSync.importFromGoogleCalendarOnly")}
                      </SelectItem>
                      <SelectItem value="export">
                        {t("pages.comp.calendar.GoogleCalendarSync.exportToGoogleCalendarOnly")}
                      </SelectItem>
                      <SelectItem value="bidirectional">
                        {t("pages.comp.calendar.GoogleCalendarSync.twoWaySyncRecommended")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Sync Controls */}
          {syncStatus.connected && syncStatus.selectedCalendarId && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">{t("pages.comp.calendar.GoogleCalendarSync.syncControls")}</CardTitle>
                <CardDescription>
                  {t("pages.comp.calendar.GoogleCalendarSync.manageSynchronizationBetweenBendoAnd")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="auto-sync">{t("pages.comp.calendar.GoogleCalendarSync.automaticSync")}</Label>
                    <p className="text-sm text-muted-foreground">
                      {t("pages.comp.calendar.GoogleCalendarSync.automaticallySyncChangesEvery15")}
                    </p>
                  </div>
                  <Switch
                    id="auto-sync"
                    checked={syncStatus.syncEnabled}
                    onCheckedChange={handleToggleAutoSync}
                  />
                </div>

                <Separator />

                <div className="space-y-2">
                  <Label>{t("pages.comp.calendar.GoogleCalendarSync.manualSync")}</Label>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => handleSync("import")}
                      disabled={loading}
                      className="flex-1"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      {t("pages.comp.calendar.GoogleCalendarSync.importFromGoogle")}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleSync("export")}
                      disabled={loading}
                      className="flex-1"
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      {t("pages.comp.calendar.GoogleCalendarSync.exportToGoogle")}
                    </Button>
                    <Button
                      onClick={() => handleSync("bidirectional")}
                      disabled={loading}
                      className="flex-1"
                    >
                      <RefreshCw className="h-4 w-4 mr-2" />
                      {t("pages.comp.calendar.GoogleCalendarSync.fullSync")}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Sync Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <AlertTriangle className="h-4 w-4" />
                {t("pages.comp.calendar.GoogleCalendarSync.importantInformation")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>
                {t("pages.comp.calendar.GoogleCalendarSync.eventsWillBeSyncedBased")}
              </p>
              <p>
                {t("pages.comp.calendar.GoogleCalendarSync.deletedEventsInOneCalendar")}
              </p>
              <p>{t("pages.comp.calendar.GoogleCalendarSync.recurringEventsAreSupportedBut")}</p>
              <p>{t("pages.comp.calendar.GoogleCalendarSync.privateEventsWillRespectPrivacy")}</p>
              <p>
                {t("pages.comp.calendar.GoogleCalendarSync.syncConflictsWillBeResolved")}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="flex justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("leases.documents.actions.close")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
