"use client";

/**
 * Bendo - Automated Notification Settings (admin)
 *
 * Every decision the automated email pipeline makes is owned here: whether it
 * runs at all, when reminders go out, how far overdue notices escalate before
 * they stop, and the do-not-disturb window they respect. The dispatcher reads
 * this policy on each cron pass, so changes apply without a restart.
 */

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  MoonStar,
  PlayCircle,
  Save,
  ShieldCheck,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { NotificationSettingsSkeleton } from "@/components/settings/settings-skeleton";
import { useAuthorization } from "@/hooks/useAuthorization";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface NotificationPolicy {
  automatedEmailsEnabled: boolean;
  dryRun: boolean;
  batchPerRecipient: boolean;
  allowTenantOptOut: boolean;
  minimumBalance: number;
  maxEmailsPerRun: number;
  backfillGraceHours: number;
  quietHours: { enabled: boolean; start: string; end: string };
  defaultTimezone: string;
  rentReminders: { enabled: boolean; daysBefore: number[] };
  overdueNotices: {
    enabled: boolean;
    startAfterDays: number;
    repeatEveryDays: number;
    maxNotices: number;
  };
  leaseExpiry: {
    enabled: boolean;
    daysBefore: number[];
    notifyStaff: boolean;
  };
}

interface Activity {
  windowDays: number;
  sent: number;
  failed: number;
  byKind: Record<string, { sent: number; failed: number }>;
  lastSentAt: string | null;
}

interface SchedulerStatus {
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastSummary: {
    dryRun: boolean;
    emailsSent: number;
    emailsFailed: number;
    reason?: string;
  } | null;
}

interface PreviewResult {
  ran: boolean;
  reason?: string;
  payments: PreviewPass;
  leaseExpiry: PreviewPass;
  capReached: boolean;
  errors: string[];
}

interface PreviewPass {
  considered: number;
  scheduled: number;
  recipients: number;
  emailsSent: number;
  alreadySent: number;
  quietHoursDeferred: number;
  optedOut: number;
  ineligible: number;
}

/** Free-text day list ⇄ number[]; kept as text so typing a comma is painless. */
function daysToText(days: number[]): string {
  return days.join(", ");
}

function textToDays(text: string): number[] {
  const parsed = text
    .split(/[,\s]+/)
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((value) => Number.isInteger(value) && value >= 0 && value <= 365);
  return Array.from(new Set(parsed)).sort((a, b) => b - a);
}

export default function NotificationSettingsPage() {
  const { t } = useLocalizationContext();
  const router = useRouter();
  const { status } = useSession();
  const { isAdmin } = useAuthorization();

  const [policy, setPolicy] = useState<NotificationPolicy | null>(null);
  const [reminderDaysText, setReminderDaysText] = useState("");
  const [expiryDaysText, setExpiryDaysText] = useState("");
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [scheduler, setScheduler] = useState<SchedulerStatus | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    if (status === "authenticated" && !isAdmin) {
      router.replace("/dashboard/settings/profile");
    }
  }, [status, isAdmin, router]);

  const applyPolicy = useCallback((next: NotificationPolicy) => {
    setPolicy(next);
    setReminderDaysText(daysToText(next.rentReminders.daysBefore));
    setExpiryDaysText(daysToText(next.leaseExpiry.daysBefore));
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/settings/notification-policy", {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to load notification settings");
      }
      const data = json.data ?? json;
      applyPolicy(data.policy as NotificationPolicy);
      setEmailConfigured(!!data.email?.configured);
      setActivity(data.activity ?? null);
      setScheduler(data.scheduler ?? null);
    } catch (error: any) {
      toast.error(error?.message || "Failed to load notification settings");
    } finally {
      setLoading(false);
    }
  }, [applyPolicy]);

  useEffect(() => {
    if (status === "authenticated" && isAdmin) loadSettings();
  }, [status, isAdmin, loadSettings]);

  const update = <K extends keyof NotificationPolicy>(
    key: K,
    value: NotificationPolicy[K]
  ) => setPolicy((prev) => (prev ? { ...prev, [key]: value } : prev));

  const handleSave = async () => {
    if (!policy) return;
    const payload: NotificationPolicy = {
      ...policy,
      rentReminders: {
        ...policy.rentReminders,
        daysBefore: textToDays(reminderDaysText),
      },
      leaseExpiry: {
        ...policy.leaseExpiry,
        daysBefore: textToDays(expiryDaysText),
      },
    };

    try {
      setSaving(true);
      const res = await fetch("/api/settings/notification-policy", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ policy: payload }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to save settings");
      const data = json.data ?? json;
      applyPolicy(data.policy as NotificationPolicy);
      setPreview(null);
      toast.success(data?.message || "Notification settings saved");
    } catch (error: any) {
      toast.error(error?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = async () => {
    try {
      setPreviewing(true);
      const res = await fetch("/api/settings/notification-policy/preview", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Preview failed");
      const data = json.data ?? json;
      setPreview(data.result as PreviewResult);
      toast.success(t("pages.dash.settings.notifications.previewCompleteNothingWasSent"));
    } catch (error: any) {
      toast.error(error?.message || "Preview failed");
    } finally {
      setPreviewing(false);
    }
  };

  // The header needs no data, so it is painted immediately and kept identical
  // across both states — only the body below it swaps from skeleton to form.
  const header = (
    <div className="space-y-1">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("nav.settings.notifications")}
      </h1>
      <p className="text-sm text-muted-foreground">
        {t("pages.dash.settings.notifications.controlTheEmailsTheSystem")}
      </p>
    </div>
  );

  // Session resolution, the admin redirect and the policy fetch all show the
  // same shape-matched skeleton, so a slow load never blanks the page or jumps
  // as one gate clears into the next.
  if (
    status === "loading" ||
    (status === "authenticated" && !isAdmin) ||
    loading ||
    !policy
  ) {
    return (
      <div className="container mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
        {header}
        <NotificationSettingsSkeleton />
      </div>
    );
  }

  const automationOff = !policy.automatedEmailsEnabled;

  // Nothing is delivered unless an external scheduler calls the cron endpoint.
  // "Never run" almost always means the buyer has not set up cron yet, and a
  // long gap means it has stopped — both look identical to a healthy install
  // from anywhere else in the app, so they are called out here.
  const lastRunAt = scheduler?.lastRunAt ? new Date(scheduler.lastRunAt) : null;
  const hoursSinceRun = lastRunAt
    ? (Date.now() - lastRunAt.getTime()) / (1000 * 60 * 60)
    : null;
  const schedulerNeverRan = policy.automatedEmailsEnabled && !lastRunAt;
  const schedulerStale =
    policy.automatedEmailsEnabled && hoursSinceRun !== null && hoursSinceRun > 26;

  return (
    <div className="container mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      {header}

      {!emailConfigured && (
        <Alert className="border-amber-500 bg-amber-50">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <AlertDescription className="text-amber-800">
            {t("pages.dash.settings.notifications.smtpIsNotConfiguredSo")}
          </AlertDescription>
        </Alert>
      )}

      {/* Scheduler health */}
      {(schedulerNeverRan || schedulerStale) && (
        <Alert className="border-red-500 bg-red-50">
          <AlertTriangle className="h-4 w-4 text-red-600" />
          <AlertDescription className="text-red-800">
            {schedulerNeverRan ? (
              <>
                <strong>{t("pages.dash.settings.notifications.theSchedulerHasNeverRun")}</strong> {t("pages.dash.settings.notifications.neverRanBody1")}{" "}
                <code className="rounded bg-red-100 px-1 py-0.5">
                  GET /api/cron/notifications
                </code>{" "}
                {t("pages.dash.settings.notifications.neverRanBody2")}{" "}
                <code className="rounded bg-red-100 px-1 py-0.5">
                  CRON_SECRET
                </code>{". "}
                {t("pages.dash.settings.notifications.neverRanBody3")}
              </>
            ) : (
              <>
                <strong>
                  {t("pages.dash.settings.notifications.theSchedulerLastRan")}
                  {Math.floor((hoursSinceRun ?? 0) / 24) >= 1
                    ? t("pages.dash.settings.notifications.daySAgo", { value: Math.floor((hoursSinceRun ?? 0) / 24) })
                    : t("pages.dash.settings.notifications.hourSAgo", { value: Math.floor(hoursSinceRun ?? 0) })}
                  .
                </strong>{" "}
                {t("pages.dash.settings.notifications.itIsExpectedToRun")}
              </>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Recent activity */}
      {activity && (
        <div className="rounded-lg bg-card p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm">
              <Mail className="h-4 w-4 text-primary" />
              <span className="font-medium">
                {t("pages.dash.settings.notifications.lastDays", { windowDays: activity.windowDays })}
              </span>
              <Badge variant="secondary">{t("pages.dash.settings.notifications.sent", { sent: activity.sent })}</Badge>
              {activity.failed > 0 && (
                <Badge variant="destructive">{t("pages.dash.settings.notifications.failed", { failed: activity.failed })}</Badge>
              )}
            </div>
            <span className="text-xs text-muted-foreground">
              {lastRunAt
                ? t("pages.dash.settings.notifications.schedulerLastRan", { value: lastRunAt.toLocaleString() })
                : t("pages.dash.settings.notifications.schedulerHasNotRunYet")}
              {activity.lastSentAt
                ? t("pages.dash.settings.notifications.lastDelivery", { value: new Date(activity.lastSentAt).toLocaleString() })
                : ""}
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {t("pages.dash.settings.notifications.everyAutomatedMessageIsRecorded")}
          </p>
        </div>
      )}

      {/* Master switches */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" /> {" "}{t("pages.dash.settings.notifications.automation")}
          </CardTitle>
          <CardDescription>
            {t("pages.dash.settings.notifications.theMasterControlForEvery")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">{t("pages.dash.settings.notifications.sendAutomatedEmails")}</Label>
              <p className="text-sm text-muted-foreground">
                {t("pages.dash.settings.notifications.turnThisOffToPause")}
              </p>
            </div>
            <Switch
              checked={policy.automatedEmailsEnabled}
              onCheckedChange={(v) => update("automatedEmailsEnabled", v)}
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">{t("pages.dash.settings.notifications.dryRun")}</Label>
              <p className="text-sm text-muted-foreground">
                {t("pages.dash.settings.notifications.theSchedulerRunsAndReports")}
              </p>
            </div>
            <Switch
              checked={policy.dryRun}
              onCheckedChange={(v) => update("dryRun", v)}
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">
                {t("pages.dash.settings.notifications.oneEmailPerTenantNot")}
              </Label>
              <p className="text-sm text-muted-foreground">
                {t("pages.dash.settings.notifications.aTenantWithThreeUnpaid")}
              </p>
            </div>
            <Switch
              checked={policy.batchPerRecipient}
              onCheckedChange={(v) => update("batchPerRecipient", v)}
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">{t("pages.dash.settings.notifications.honourTenantPreferences")}</Label>
              <p className="text-sm text-muted-foreground">
                {t("pages.dash.settings.notifications.tenantsMaySwitchTheirOwn")}
              </p>
            </div>
            <Switch
              checked={policy.allowTenantOptOut}
              onCheckedChange={(v) => update("allowTenantOptOut", v)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Rent reminders */}
      <Card className={automationOff ? "opacity-60" : undefined}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" /> {" "}{t("pages.dash.settings.notifications.upcomingRentReminders")}
          </CardTitle>
          <CardDescription>
            {t("pages.dash.settings.notifications.sentBeforeAnInvoiceFalls")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">{t("pages.comp.financial.FinancialSettingsPage.enabled")}</Label>
            </div>
            <Switch
              checked={policy.rentReminders.enabled}
              onCheckedChange={(v) =>
                update("rentReminders", { ...policy.rentReminders, enabled: v })
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="reminderDays">{t("pages.dash.settings.notifications.daysBeforeTheDueDate")}</Label>
            <Input
              id="reminderDays"
              placeholder="7, 3, 1"
              value={reminderDaysText}
              onChange={(e) => setReminderDaysText(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("pages.dash.settings.notifications.commaSeparatedEachDaySends")}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Overdue notices */}
      <Card className={automationOff ? "opacity-60" : undefined}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" /> {" "}{t("pages.dash.settings.notifications.overdueNotices")}
          </CardTitle>
          <CardDescription>
            {t("pages.dash.settings.notifications.theEscalationLadderForUnpaid")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">{t("pages.comp.financial.FinancialSettingsPage.enabled")}</Label>
            </div>
            <Switch
              checked={policy.overdueNotices.enabled}
              onCheckedChange={(v) =>
                update("overdueNotices", {
                  ...policy.overdueNotices,
                  enabled: v,
                })
              }
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="startAfterDays">{t("pages.dash.settings.notifications.firstNoticeAfter")}</Label>
              <Input
                id="startAfterDays"
                type="number"
                min={0}
                max={90}
                value={policy.overdueNotices.startAfterDays}
                onChange={(e) =>
                  update("overdueNotices", {
                    ...policy.overdueNotices,
                    startAfterDays: Number(e.target.value),
                  })
                }
              />
              <p className="text-xs text-muted-foreground">{t("pages.dash.settings.notifications.daysPastDue")}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="repeatEveryDays">{t("pages.dash.settings.notifications.thenRepeatEvery")}</Label>
              <Input
                id="repeatEveryDays"
                type="number"
                min={1}
                max={90}
                value={policy.overdueNotices.repeatEveryDays}
                onChange={(e) =>
                  update("overdueNotices", {
                    ...policy.overdueNotices,
                    repeatEveryDays: Number(e.target.value),
                  })
                }
              />
              <p className="text-xs text-muted-foreground">{t("pages.dash.settings.notifications.daysUnit")}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="maxNotices">{t("pages.dash.settings.notifications.stopAfter")}</Label>
              <Input
                id="maxNotices"
                type="number"
                min={0}
                max={50}
                value={policy.overdueNotices.maxNotices}
                onChange={(e) =>
                  update("overdueNotices", {
                    ...policy.overdueNotices,
                    maxNotices: Number(e.target.value),
                  })
                }
              />
              <p className="text-xs text-muted-foreground">
                {t("pages.dash.settings.notifications.noticesZeroNever")}
              </p>
            </div>
          </div>

          {policy.overdueNotices.maxNotices === 0 && (
            <Alert className="border-amber-500 bg-amber-50">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-amber-800">
                {t("pages.dash.settings.notifications.withNoLimitATenant", { repeatEveryDays: policy.overdueNotices.repeatEveryDays })}
              </AlertDescription>
            </Alert>
          )}

          <Separator />

          <div className="space-y-2">
            <Label htmlFor="minimumBalance">{t("pages.dash.settings.notifications.ignoreBalancesAtOrBelow")}</Label>
            <Input
              id="minimumBalance"
              type="number"
              min={0}
              step="0.01"
              value={policy.minimumBalance}
              onChange={(e) =>
                update("minimumBalance", Number(e.target.value))
              }
            />
            <p className="text-xs text-muted-foreground">
              {t("pages.dash.settings.notifications.stopsRoundingRemaindersFromTriggering")}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Lease expiry */}
      <Card className={automationOff ? "opacity-60" : undefined}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5" /> {" "}{t("pages.dash.settings.notifications.leaseExpiryNotices")}
          </CardTitle>
          <CardDescription>
            {t("pages.dash.settings.notifications.renewalWarningsForTenantsAnd")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">{t("pages.comp.financial.FinancialSettingsPage.enabled")}</Label>
            </div>
            <Switch
              checked={policy.leaseExpiry.enabled}
              onCheckedChange={(v) =>
                update("leaseExpiry", { ...policy.leaseExpiry, enabled: v })
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="expiryDays">{t("pages.dash.settings.notifications.daysBeforeExpiry")}</Label>
            <Input
              id="expiryDays"
              placeholder="90, 60, 30, 14, 7"
              value={expiryDaysText}
              onChange={(e) => setExpiryDaysText(e.target.value)}
            />
          </div>
          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">{t("pages.dash.settings.notifications.alsoNotifyOwnerAndManager")}</Label>
              <p className="text-sm text-muted-foreground">
                {t("pages.dash.settings.notifications.staffNoticesIgnoreQuietHours")}
              </p>
            </div>
            <Switch
              checked={policy.leaseExpiry.notifyStaff}
              onCheckedChange={(v) =>
                update("leaseExpiry", { ...policy.leaseExpiry, notifyStaff: v })
              }
            />
          </div>
        </CardContent>
      </Card>

      {/* Delivery window & safety limits */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MoonStar className="h-5 w-5" /> {" "}{t("pages.dash.settings.notifications.deliveryWindowLimits")}
          </CardTitle>
          <CardDescription>
            {t("pages.dash.settings.notifications.whenTenantsMayBeContacted")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">{t("pages.dash.settings.notifications.quietHours")}</Label>
              <p className="text-sm text-muted-foreground">
                {t("pages.dash.settings.notifications.noticesAreHeldOutsideThis")}
              </p>
            </div>
            <Switch
              checked={policy.quietHours.enabled}
              onCheckedChange={(v) =>
                update("quietHours", { ...policy.quietHours, enabled: v })
              }
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="quietStart">{t("pages.dash.settings.notifications.quietFrom")}</Label>
              <Input
                id="quietStart"
                type="time"
                value={policy.quietHours.start}
                onChange={(e) =>
                  update("quietHours", {
                    ...policy.quietHours,
                    start: e.target.value,
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quietEnd">{t("pages.dash.settings.notifications.quietUntil")}</Label>
              <Input
                id="quietEnd"
                type="time"
                value={policy.quietHours.end}
                onChange={(e) =>
                  update("quietHours", {
                    ...policy.quietHours,
                    end: e.target.value,
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="defaultTimezone">{t("pages.dash.settings.notifications.defaultTimezone")}</Label>
              <Input
                id="defaultTimezone"
                placeholder="America/New_York"
                value={policy.defaultTimezone}
                onChange={(e) => update("defaultTimezone", e.target.value)}
              />
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="maxEmailsPerRun">{t("pages.dash.settings.notifications.maximumEmailsPerRun")}</Label>
              <Input
                id="maxEmailsPerRun"
                type="number"
                min={1}
                max={5000}
                value={policy.maxEmailsPerRun}
                onChange={(e) =>
                  update("maxEmailsPerRun", Number(e.target.value))
                }
              />
              <p className="text-xs text-muted-foreground">
                {t("pages.dash.settings.notifications.aBlastRadiusLimitAnything")}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="backfillGraceHours">{t("pages.dash.settings.notifications.catchUpWindowHours")}</Label>
              <Input
                id="backfillGraceHours"
                type="number"
                min={1}
                max={720}
                value={policy.backfillGraceHours}
                onChange={(e) =>
                  update("backfillGraceHours", Number(e.target.value))
                }
              />
              <p className="text-xs text-muted-foreground">
                {t("pages.dash.settings.notifications.aNoticeMissedByMore")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
        <Button
          variant="outline"
          onClick={handlePreview}
          disabled={previewing || saving}
        >
          {previewing ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {" "}{t("pages.comp.notifications.pushToggle.checking")}
            </>
          ) : (
            <>
              <PlayCircle className="mr-2 h-4 w-4" /> {" "}{t("pages.dash.settings.notifications.previewNextRun")}
            </>
          )}
        </Button>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {" "}{t("pages.comp.invoice.PaymentRecordDialog.saving")}
            </>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" /> {" "}{t("calendar.settingsModal.save")}
            </>
          )}
        </Button>
      </div>

      {/* Preview result */}
      {preview && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" /> {" "}{t("pages.dash.settings.notifications.previewResult")}
            </CardTitle>
            <CardDescription>
              {t("pages.dash.settings.notifications.basedOnTheSavedPolicy")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {!preview.ran && preview.reason ? (
              <Alert className="border-amber-500 bg-amber-50">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-amber-800">
                  {preview.reason}
                </AlertDescription>
              </Alert>
            ) : (
              <>
                {(
                  [
                    ["Payment notices", preview.payments],
                    ["Lease expiry notices", preview.leaseExpiry],
                  ] as const
                ).map(([label, pass]) => (
                  <div key={label} className="rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
                    <p className="font-medium">{label}</p>
                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground sm:grid-cols-3">
                      <span>{t("pages.dash.settings.notifications.wouldEmail", { emailsSent: pass.emailsSent })}</span>
                      <span>{t("pages.dash.settings.notifications.recipients", { recipients: pass.recipients })}</span>
                      <span>{t("pages.dash.settings.notifications.itemsDue", { scheduled: pass.scheduled })}</span>
                      <span>{t("pages.dash.settings.notifications.alreadySent", { alreadySent: pass.alreadySent })}</span>
                      <span>{t("pages.dash.settings.notifications.heldForQuietHours", { quietHoursDeferred: pass.quietHoursDeferred })}</span>
                      <span>{t("pages.dash.settings.notifications.optedOut", { optedOut: pass.optedOut })}</span>
                    </div>
                  </div>
                ))}
                {preview.capReached && (
                  <Alert className="border-amber-500 bg-amber-50">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <AlertDescription className="text-amber-800">
                      {t("pages.dash.settings.notifications.thePerRunEmailLimit")}
                    </AlertDescription>
                  </Alert>
                )}
              </>
            )}
            {preview.errors.length > 0 && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
                <p className="font-medium">{t("pages.dash.settings.notifications.errors")}</p>
                <ul className="mt-1 list-inside list-disc">
                  {preview.errors.slice(0, 5).map((error, index) => (
                    <li key={index}>{error}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        {t("pages.dash.settings.notifications.cronNote1")}{" "}
        <code className="rounded bg-muted px-1 py-0.5">
          GET /api/cron/notifications
        </code>{" "}
        {t("pages.dash.settings.notifications.cronNote2")}{" "}
        <code className="rounded bg-muted px-1 py-0.5">CRON_SECRET</code>
        {t("pages.dash.settings.notifications.cronNote3")}
      </p>
    </div>
  );
}
