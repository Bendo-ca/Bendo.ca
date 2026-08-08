"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Cloud,
  HardDrive,
  Loader2,
  Eye,
  EyeOff,
  Database,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  Globe,
  User as UserIcon,
  Check,
  PlugZap,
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
import { cn } from "@/lib/utils";

type Provider = "cloudflare_r2" | "local";

interface R2Form {
  enabled: boolean;
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

interface StorageForm {
  provider: Provider;
  maxFileSizeMB: number;
  r2: R2Form;
}

interface ActiveInfo {
  provider: Provider;
  r2Source: "database" | "environment";
  r2Configured: boolean;
}

const DEFAULT_FORM: StorageForm = {
  provider: "local",
  maxFileSizeMB: 10,
  r2: {
    enabled: false,
    accountId: "",
    accessKeyId: "",
    secretAccessKey: "",
    bucketName: "",
    publicUrl: "",
  },
};

const PROVIDERS: {
  id: Provider;
  title: string;
  description: string;
  icon: typeof Cloud;
}[] = [
  {
    id: "local",
    title: "Local Storage",
    description: "Store files on this server (public/uploads). No setup needed.",
    icon: HardDrive,
  },
  {
    id: "cloudflare_r2",
    title: "Cloudflare R2",
    description: "S3-compatible object storage with no egress fees.",
    icon: Cloud,
  },
];

export function StorageSettingsForm() {
  const [form, setForm] = useState<StorageForm>(DEFAULT_FORM);
  const [hasSecret, setHasSecret] = useState(false);
  const [active, setActive] = useState<ActiveInfo | null>(null);
  const [envR2Configured, setEnvR2Configured] = useState(false);
  const [showSecret, setShowSecret] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const setR2 = <K extends keyof R2Form>(key: K, value: R2Form[K]) =>
    setForm((prev) => ({ ...prev, r2: { ...prev.r2, [key]: value } }));

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/settings/storage", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to load settings");
      const data = json.data ?? json;
      const s = data.settings;
      setForm({
        provider: s.provider === "cloudflare_r2" ? "cloudflare_r2" : "local",
        maxFileSizeMB: s.maxFileSizeMB ?? 10,
        r2: {
          enabled: !!s.r2?.enabled,
          accountId: s.r2?.accountId || "",
          accessKeyId: s.r2?.accessKeyId || "",
          secretAccessKey: "",
          bucketName: s.r2?.bucketName || "",
          publicUrl: s.r2?.publicUrl || "",
        },
      });
      setHasSecret(!!s.r2?.hasSecret);
      setActive(data.active || null);
      setEnvR2Configured(!!data.env?.r2Configured);
    } catch (error: any) {
      toast.error(error?.message || "Failed to load storage settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await fetch("/api/settings/storage", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to save settings");
      const data = json.data ?? json;
      toast.success(data?.message || "Storage settings saved");
      await loadSettings();
    } catch (error: any) {
      toast.error(error?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    try {
      setTesting(true);
      const res = await fetch("/api/settings/storage/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form.r2),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Connection test failed");
      const data = json.data ?? json;
      toast.success(data?.message || "Connection successful");
    } catch (error: any) {
      toast.error(error?.message || "Connection test failed");
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const canTest =
    !!form.r2.accountId &&
    !!form.r2.accessKeyId &&
    !!form.r2.bucketName &&
    (!!form.r2.secretAccessKey || hasSecret);

  return (
    <div className="space-y-6">
      {/* Active source banner */}
      {active && (
        <div className="rounded-lg bg-card p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {active.provider === "cloudflare_r2" ? (
                <Cloud className="h-4 w-4 text-primary" />
              ) : (
                <HardDrive className="h-4 w-4 text-muted-foreground" />
              )}
              <span className="text-sm font-medium">Active storage:</span>
              <Badge
                variant={
                  active.provider === "cloudflare_r2" ? "default" : "secondary"
                }
              >
                {active.provider === "cloudflare_r2"
                  ? "Cloudflare R2"
                  : "Local Storage"}
              </Badge>
            </div>
            {active.provider === "cloudflare_r2" ? (
              <div className="flex items-center gap-2 text-sm">
                {active.r2Configured ? (
                  <span className="flex items-center gap-1 text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" /> Connected
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-amber-600">
                    <AlertTriangle className="h-4 w-4" /> Not configured
                  </span>
                )}
              </div>
            ) : (
              <span className="flex items-center gap-1 text-sm text-emerald-600">
                <CheckCircle2 className="h-4 w-4" /> Ready
              </span>
            )}
          </div>
          {active.provider === "cloudflare_r2" && (
            <p className="mt-2 text-xs text-muted-foreground">
              R2 credentials source:{" "}
              <span className="font-medium">
                {active.r2Source === "database"
                  ? "Database (this page)"
                  : "Environment (.env)"}
              </span>
              . Database credentials take priority when enabled; otherwise the
              app falls back to environment variables
              {envR2Configured ? " (currently detected)." : " (not detected)."}
            </p>
          )}
        </div>
      )}

      {/* Provider selection */}
      <Card>
        <CardHeader>
          <CardTitle>Storage Provider</CardTitle>
          <CardDescription>
            Choose where newly uploaded files are stored. Existing files keep
            working regardless of the active provider.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            {PROVIDERS.map((p) => {
              const ProviderIcon = p.icon;
              const activeCard = form.provider === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({ ...prev, provider: p.id }))
                  }
                  className={cn(
                    "relative flex flex-col items-start gap-2 rounded-lg border p-4 text-left transition-colors",
                    activeCard
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "hover:border-primary/40 hover:bg-muted/40"
                  )}
                >
                  {activeCard && (
                    <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                  <span
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-md",
                      activeCard
                        ? "bg-primary/10 text-primary"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    <ProviderIcon className="h-5 w-5" />
                  </span>
                  <span className="text-sm font-semibold">{p.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {p.description}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Cloudflare R2 configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Cloud className="h-5 w-5" /> Cloudflare R2 Configuration
          </CardTitle>
          <CardDescription>
            Credentials for your R2 bucket. Required when Cloudflare R2 is the
            active provider.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Enable DB creds toggle */}
          <div className="flex items-start justify-between gap-4 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <div className="space-y-0.5">
              <Label className="text-base">Use database R2 credentials</Label>
              <p className="text-sm text-muted-foreground">
                When on, the credentials below override the R2 environment
                variables.
              </p>
            </div>
            <Switch
              checked={form.r2.enabled}
              onCheckedChange={(v) => setR2("enabled", v)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="accountId" className="flex items-center gap-1.5">
                <UserIcon className="h-3.5 w-3.5" /> Account ID
              </Label>
              <Input
                id="accountId"
                placeholder="924f384d9fd38e98ac8a9c8ffa191232"
                value={form.r2.accountId}
                onChange={(e) => setR2("accountId", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Cloudflare Dashboard → R2 → Overview.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="bucketName" className="flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5" /> Bucket Name
              </Label>
              <Input
                id="bucketName"
                placeholder="my-bucket"
                value={form.r2.bucketName}
                onChange={(e) => setR2("bucketName", e.target.value)}
              />
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="accessKeyId" className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" /> Access Key ID
              </Label>
              <Input
                id="accessKeyId"
                autoComplete="off"
                className="font-mono"
                placeholder="da8223d7f464d2a4ec595d70e16339e4"
                value={form.r2.accessKeyId}
                onChange={(e) => setR2("accessKeyId", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label
                htmlFor="secretAccessKey"
                className="flex items-center gap-1.5"
              >
                <KeyRound className="h-3.5 w-3.5" /> Secret Access Key
              </Label>
              <div className="relative">
                <Input
                  id="secretAccessKey"
                  type={showSecret ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder={
                    hasSecret ? "•••••••• (unchanged)" : "Your R2 secret key"
                  }
                  value={form.r2.secretAccessKey}
                  onChange={(e) => setR2("secretAccessKey", e.target.value)}
                  className="pr-10 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  tabIndex={-1}
                >
                  {showSecret ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {hasSecret && (
                <p className="text-xs text-muted-foreground">
                  Leave blank to keep the saved secret.
                </p>
              )}
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <Label htmlFor="publicUrl" className="flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5" /> Public URL / CDN
            </Label>
            <Input
              id="publicUrl"
              placeholder="https://pub-xxxxxxxx.r2.dev"
              value={form.r2.publicUrl}
              onChange={(e) => setR2("publicUrl", e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              The public bucket URL used to serve uploaded files.
            </p>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={handleTest}
              disabled={testing || !canTest}
            >
              {testing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Testing…
                </>
              ) : (
                <>
                  <PlugZap className="mr-2 h-4 w-4" /> Test Connection
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Upload limits */}
      <Card>
        <CardHeader>
          <CardTitle>Upload Limits</CardTitle>
          <CardDescription>
            Applies to every file uploaded through the Media library.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="maxFileSizeMB">Maximum file size (MB)</Label>
              <Input
                id="maxFileSizeMB"
                type="number"
                min={1}
                max={1024}
                value={form.maxFileSizeMB}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    maxFileSizeMB: Number(e.target.value),
                  }))
                }
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Save */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {form.provider === "local" ? (
            <span className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5" /> Files are stored on this
              server under <code className="text-[11px]">/uploads</code>.
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              <Cloud className="h-3.5 w-3.5" /> New uploads will go to your R2
              bucket.
            </span>
          )}
        </p>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving…
            </>
          ) : (
            "Save Settings"
          )}
        </Button>
      </div>
    </div>
  );
}
