"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { toast } from "sonner";
import {
  Server,
  Send,
  Loader2,
  Eye,
  EyeOff,
  Database,
  HardDrive,
  CheckCircle2,
  AlertTriangle,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthorization } from "@/hooks/useAuthorization";
import { clearCompanyInfoCache } from "@/lib/utils/company-info";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
type Encryption = "none" | "tls" | "ssl";

interface EmailForm {
  enabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassword: string;
  fromEmail: string;
  fromName: string;
  adminEmail: string;
  encryption: Encryption;
}

interface ActiveInfo {
  source: "database" | "environment";
  configured: boolean;
  host?: string;
  port?: number;
  fromEmail?: string;
  fromName?: string;
}

const DEFAULT_FORM: EmailForm = {
  enabled: false,
  smtpHost: "",
  smtpPort: 587,
  smtpUser: "",
  smtpPassword: "",
  fromEmail: "",
  fromName: "",
  adminEmail: "",
  encryption: "tls",
};

export default function EmailSettingsPage() {
  const { t } = useLocalizationContext();
  const router = useRouter();
  const { data: session, status } = useSession();
  const { isAdmin } = useAuthorization();

  const [form, setForm] = useState<EmailForm>(DEFAULT_FORM);
  const [hasPassword, setHasPassword] = useState(false);
  const [active, setActive] = useState<ActiveInfo | null>(null);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testRecipient, setTestRecipient] = useState("");

  // Admin-only guard.
  useEffect(() => {
    if (status === "authenticated" && !isAdmin) {
      router.replace("/dashboard/settings/profile");
    }
  }, [status, isAdmin, router]);

  const setField = <K extends keyof EmailForm>(key: K, value: EmailForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/settings/email", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to load email settings");
      }
      const data = json.data ?? json;
      const s = data.settings;
      setForm({
        enabled: !!s.enabled,
        smtpHost: s.smtpHost || "",
        smtpPort: s.smtpPort ?? 587,
        smtpUser: s.smtpUser || "",
        smtpPassword: "",
        fromEmail: s.fromEmail || "",
        fromName: s.fromName || "",
        adminEmail: s.adminEmail || "",
        encryption: (s.encryption as Encryption) || "tls",
      });
      setHasPassword(!!s.hasPassword);
      setActive(data.active || null);
      setEnvConfigured(!!data.env?.configured);
    } catch (error: any) {
      toast.error(error?.message || "Failed to load email settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === "authenticated" && isAdmin) {
      loadSettings();
      if (session?.user?.email) setTestRecipient(session.user.email);
    }
  }, [status, isAdmin, session?.user?.email, loadSettings]);

  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await fetch("/api/settings/email", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to save settings");
      }
      const data = json.data ?? json;
      toast.success(data?.message || "Email settings saved");
      // The From Email is the "Bill From" contact on invoices/receipts, so the
      // cached company info has to be dropped or documents keep the old one.
      clearCompanyInfoCache();
      // Refresh from the server so masked state / active source stay accurate.
      await loadSettings();
    } catch (error: any) {
      toast.error(error?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!testRecipient) {
      toast.error(t("pages.dash.settings.email.enterARecipientEmailAddress"));
      return;
    }
    try {
      setTesting(true);
      const res = await fetch("/api/settings/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, to: testRecipient }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to send test email");
      }
      const data = json.data ?? json;
      toast.success(data?.message || "Test email sent");
    } catch (error: any) {
      toast.error(error?.message || "Failed to send test email");
    } finally {
      setTesting(false);
    }
  };

  if (status === "loading" || (status === "authenticated" && !isAdmin)) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("pages.dash.settings.email.emailConfiguration")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("pages.dash.settings.email.configureTheSmtpServerUsed")}
        </p>
      </div>

      {/* Active source banner */}
      {active && (
        <div className="rounded-lg bg-card p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {active.source === "database" ? (
                <Database className="h-4 w-4 text-primary" />
              ) : (
                <HardDrive className="h-4 w-4 text-muted-foreground" />
              )}
              <span className="text-sm font-medium">{t("pages.dash.settings.email.activeSource")}</span>
              <Badge
                variant={active.source === "database" ? "default" : "secondary"}
              >
                {active.source === "database"
                  ? t("pages.dash.settings.email.databaseThisPage")
                  : t("pages.dash.settings.email.environmentEnv")}
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-sm">
              {active.configured ? (
                <span className="flex items-center gap-1 text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" /> {" "}{t("pages.dash.settings.email.readyToSend")}
                </span>
              ) : (
                <span className="flex items-center gap-1 text-amber-600">
                  <AlertTriangle className="h-4 w-4" /> {" "}{t("pages.dash.settings.email.notConfigured")}
                </span>
              )}
            </div>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {t("pages.dash.settings.email.databaseSettingsTakePriorityWhen")}
            {envConfigured ? t("pages.dash.settings.email.currentlyConfigured") : t("pages.dash.settings.email.notDetected")}
          </p>
        </div>
      )}

      {/* SMTP configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="h-5 w-5" /> {" "}{t("pages.dash.settings.email.smtpServer")}
          </CardTitle>
          <CardDescription>
            {t("pages.dash.settings.email.credentialsForYourEmailProvider")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Enable toggle */}
          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">{t("pages.dash.settings.email.useDatabaseSmtpSettings")}</Label>
              <p className="text-sm text-muted-foreground">
                {t("pages.dash.settings.email.whenOnTheseSettingsOverride")}
              </p>
            </div>
            <Switch
              checked={form.enabled}
              onCheckedChange={(v) => setField("enabled", v)}
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="smtpHost">{t("pages.dash.settings.email.smtpHost")}</Label>
                  <Input
                    id="smtpHost"
                    placeholder="smtp.gmail.com"
                    value={form.smtpHost}
                    onChange={(e) => setField("smtpHost", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="smtpPort">{t("pages.dash.settings.email.port")}</Label>
                  <Input
                    id="smtpPort"
                    type="number"
                    placeholder="587"
                    value={form.smtpPort}
                    onChange={(e) =>
                      setField("smtpPort", Number(e.target.value))
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="encryption">{t("pages.dash.settings.email.encryption")}</Label>
                <Select
                  value={form.encryption}
                  onValueChange={(v) => setField("encryption", v as Encryption)}
                >
                  <SelectTrigger id="encryption">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tls">{t("pages.dash.settings.email.starttls587")}</SelectItem>
                    <SelectItem value="ssl">{t("pages.dash.settings.email.sslTls465")}</SelectItem>
                    <SelectItem value="none">{t("expenses.categories.none")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="smtpUser">{t("pages.dash.settings.email.smtpUsername")}</Label>
                  <Input
                    id="smtpUser"
                    autoComplete="off"
                    placeholder="you@example.com"
                    value={form.smtpUser}
                    onChange={(e) => setField("smtpUser", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="smtpPassword">{t("pages.dash.settings.email.smtpPassword")}</Label>
                  <div className="relative">
                    <Input
                      id="smtpPassword"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder={
                        hasPassword ? "•••••••• (unchanged)" : "App password"
                      }
                      value={form.smtpPassword}
                      onChange={(e) => setField("smtpPassword", e.target.value)}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      tabIndex={-1}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {hasPassword && (
                    <p className="text-xs text-muted-foreground">
                      {t("pages.dash.settings.email.leaveBlankToKeepThe")}
                    </p>
                  )}
                </div>
              </div>

              <Separator />

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="fromName">{t("pages.dash.settings.email.fromName")}</Label>
                  <Input
                    id="fromName"
                    placeholder={t("app.name")}
                    value={form.fromName}
                    onChange={(e) => setField("fromName", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="fromEmail">{t("pages.dash.settings.email.fromEmail")}</Label>
                  <Input
                    id="fromEmail"
                    type="email"
                    placeholder="noreply@example.com"
                    value={form.fromEmail}
                    onChange={(e) => setField("fromEmail", e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="adminEmail">{t("pages.dash.settings.email.adminReplyToEmail")}</Label>
                <Input
                  id="adminEmail"
                  type="email"
                  placeholder="admin@example.com"
                  value={form.adminEmail}
                  onChange={(e) => setField("adminEmail", e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {t("pages.dash.settings.email.usedAsTheReplyTo")}
                </p>
              </div>

              <div className="flex justify-end">
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {" "}{t("pages.comp.invoice.PaymentRecordDialog.saving")}
                    </>
                  ) : (
                    t("calendar.settingsModal.save")
                  )}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Test email */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Send className="h-5 w-5" /> {" "}{t("calendar.settingsModal.email.sendTest")}
          </CardTitle>
          <CardDescription>
            {t("pages.dash.settings.email.sendsATestMessageUsing")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-2">
              <Label htmlFor="testRecipient">{t("pages.dash.settings.email.recipient")}</Label>
              <Input
                id="testRecipient"
                type="email"
                placeholder="recipient@example.com"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
              />
            </div>
            <Button
              variant="outline"
              onClick={handleTest}
              disabled={testing}
              className="sm:w-auto"
            >
              {testing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {" "}{t("inquiries.actions.sending")}
                </>
              ) : (
                <>
                  <Send className="mr-2 h-4 w-4" /> {" "}{t("pages.dash.settings.email.sendTest")}
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
