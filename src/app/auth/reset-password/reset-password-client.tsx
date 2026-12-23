"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { toast } from "sonner";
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
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { tApi } from "@/lib/i18n/api-messages";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Loader2,
  Lock,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

interface Branding {
  logoLight: string;
  logoDark: string;
  favicon: string;
  primaryColor: string;
  secondaryColor: string;
  companyName: string;
}

const DEFAULT_BRANDING: Branding = {
  logoLight: "/images/logo-light.png",
  logoDark: "/images/logo-dark.png",
  favicon: "/favicon.ico",
  primaryColor: "#3B82F6",
  secondaryColor: "#64748B",
  companyName: "Bendo",
};

// Matches the API's zod schema (password.min(6)).
const MIN_PASSWORD_LENGTH = 6;

interface ResetPasswordClientProps {
  initialBranding: Branding;
}

type TokenStatus = "verifying" | "valid" | "invalid" | "done";

export function ResetPasswordClient({
  initialBranding,
}: ResetPasswordClientProps) {
  const { t } = useLocalizationContext();
  return (
    <Suspense
      fallback={
        <ResetPasswordShell branding={initialBranding}>
          <Card>
            <CardContent className="flex items-center justify-center gap-2 py-10 text-sm text-gray-600 dark:text-gray-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t("auth.reset.loading")}
            </CardContent>
          </Card>
        </ResetPasswordShell>
      }
    >
      <ResetPasswordForm initialBranding={initialBranding} />
    </Suspense>
  );
}

function ResetPasswordForm({ initialBranding }: ResetPasswordClientProps) {
  const router = useRouter();
  const { t } = useLocalizationContext();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const branding = { ...DEFAULT_BRANDING, ...initialBranding };

  const [status, setStatus] = useState<TokenStatus>("verifying");
  const [tokenError, setTokenError] = useState("");
  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Verify the reset token on mount before showing the form.
  useEffect(() => {
    let cancelled = false;

    if (!token) {
      setStatus("invalid");
      setTokenError(t("apiError.Invalid or expired reset token"));
      return;
    }

    (async () => {
      try {
        const res = await fetch(
          `/api/auth/reset-password?token=${encodeURIComponent(token)}`,
        );
        const payload = await res.json().catch(() => null);

        if (cancelled) return;

        if (res.ok && payload?.success) {
          setEmail(payload?.data?.email ?? "");
          setStatus("valid");
        } else {
          setTokenError(
            tApi(t, payload?.error, t("apiError.Invalid or expired reset token")),
          );
          setStatus("invalid");
        }
      } catch {
        if (cancelled) return;
        setTokenError(t("apiError.Invalid or expired reset token"));
        setStatus("invalid");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t("auth.reset.tooShort", { min: MIN_PASSWORD_LENGTH }));
      return;
    }

    if (password !== confirmPassword) {
      setError(t("auth.reset.mismatch"));
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, confirmPassword }),
      });
      const payload = await res.json().catch(() => null);

      if (res.ok && payload?.success) {
        toast.success(
          tApi(t, payload?.message, t("apiError.Password has been reset successfully")),
        );
        setStatus("done");
        setTimeout(() => {
          router.push("/auth/signin");
        }, 2000);
      } else {
        setError(tApi(t, payload?.error, t("apiError.Failed to reset password")));
        setIsSubmitting(false);
      }
    } catch {
      setError(t("auth.reset.errorGeneric"));
      setIsSubmitting(false);
    }
  };

  return (
    <ResetPasswordShell branding={branding}>
      {status === "verifying" && (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-10 text-sm text-gray-600 dark:text-gray-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("auth.reset.verifying")}
          </CardContent>
        </Card>
      )}

      {status === "invalid" && (
        <Card>
          <CardHeader>
            <CardTitle>{t("auth.reset.invalidTitle")}</CardTitle>
            <CardDescription>
              {t("auth.reset.invalidBody")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{tokenError}</AlertDescription>
            </Alert>
            <Button asChild className="w-full">
              <Link href="/auth/forgot-password">{t("auth.reset.requestNew")}</Link>
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link href="/auth/signin">{t("auth.common.backToSignIn")}</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {status === "done" && (
        <Card>
          <CardHeader>
            <CardTitle>{t("auth.reset.doneTitle")}</CardTitle>
            <CardDescription>
              {t("auth.reset.doneBody")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert>
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>
                {t("auth.reset.doneRedirect")}
              </AlertDescription>
            </Alert>
            <Button asChild className="w-full">
              <Link href="/auth/signin">{t("auth.reset.continue")}</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {status === "valid" && (
        <Card>
          <CardHeader>
            <CardTitle>{t("auth.reset.formTitle")}</CardTitle>
            <CardDescription>
              {email
                ? t("auth.reset.formForEmail", { email })
                : t("auth.reset.formForAccount")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-2">
                <Label htmlFor="password">{t("auth.reset.newPassword")}</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("auth.reset.newPasswordPh")}
                    className="pl-10"
                    minLength={MIN_PASSWORD_LENGTH}
                    required
                  />
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {t("auth.reset.minLength", { min: MIN_PASSWORD_LENGTH })}
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">{t("auth.reset.confirm")}</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t("auth.reset.confirmPh")}
                    className="pl-10"
                    minLength={MIN_PASSWORD_LENGTH}
                    required
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {t("auth.reset.submitting")}
                  </>
                ) : (
                  t("auth.reset.submit")
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </ResetPasswordShell>
  );
}

function ResetPasswordShell({
  branding,
  children,
}: {
  branding: Branding;
  children: React.ReactNode;
}) {
  const [logoError, setLogoError] = useState(false);
  const { t } = useLocalizationContext();

  // Branding is fully DB-backed; nothing ships as a static file. When no custom
  // logo is uploaded the stored value is just a placeholder path
  // (e.g. "/images/logo-light.png") that 404s, so treat those as "no logo" and
  // fall back to the dynamic company-name wordmark instead of fetching a file
  // that doesn't exist. Mirrors the sidebar's isMissingLogoAsset guard.
  const companyName = (branding.companyName ?? "").trim() || "Bendo";
  const isMissingLogoAsset = (url?: string) =>
    !url || url.startsWith("/images/logo");
  const lightLogo = !isMissingLogoAsset(branding.logoLight)
    ? branding.logoLight
    : branding.logoDark;
  const darkLogo = !isMissingLogoAsset(branding.logoDark)
    ? branding.logoDark
    : branding.logoLight;
  const showLogo = !isMissingLogoAsset(lightLogo) && !logoError;

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 py-12 px-4 sm:px-6 lg:px-8">
      <div className="absolute right-5 top-5 z-10 sm:right-8 sm:top-7">
        <LanguageSwitcher variant="app" />
      </div>
      <div className="max-w-lg w-full space-y-8">
        {/* Header */}
        <div className="text-center">
          <div className="flex justify-center items-center">
            {showLogo ? (
              <>
                <Image
                  src={lightLogo}
                  alt={companyName}
                  width={200}
                  height={64}
                  style={{ width: "auto" }}
                  className="h-16 w-auto max-w-50 object-contain dark:hidden"
                  onError={() => setLogoError(true)}
                />
                <Image
                  src={darkLogo}
                  alt={companyName}
                  width={200}
                  height={64}
                  style={{ width: "auto" }}
                  className="h-16 w-auto max-w-50 object-contain hidden dark:block"
                  onError={() => setLogoError(true)}
                />
              </>
            ) : (
              <span className="text-3xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
                {companyName}
              </span>
            )}
          </div>
          <h2 className="mt-6 text-3xl font-extrabold text-gray-900 dark:text-gray-100">
            {t("auth.reset.heading")}
          </h2>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {t("auth.reset.subheading")}
          </p>
        </div>

        {children}
      </div>
    </div>
  );
}
