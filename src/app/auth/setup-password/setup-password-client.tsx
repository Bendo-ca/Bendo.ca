"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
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
  XCircle,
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

// Must match the password rule enforced by the API's zod schema
// (src/app/api/auth/setup-password/route.ts): min 6, confirm must match.
const MIN_PASSWORD_LENGTH = 6;

type TokenStatus = "validating" | "valid" | "invalid";

interface SetupPasswordClientProps {
  initialBranding: Branding;
}

function SetupPasswordInner({ initialBranding }: SetupPasswordClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLocalizationContext();
  const token = searchParams.get("token") || "";

  const branding = { ...DEFAULT_BRANDING, ...initialBranding };

  const [tokenStatus, setTokenStatus] = useState<TokenStatus>("validating");
  const [tokenError, setTokenError] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [logoError, setLogoError] = useState(false);

  // Validate the invitation token on mount before showing the form.
  useEffect(() => {
    if (!token) {
      setTokenStatus("invalid");
      setTokenError(t("auth.setup.noToken"));
      return;
    }

    let active = true;

    (async () => {
      try {
        const res = await fetch(
          `/api/auth/setup-password?token=${encodeURIComponent(token)}`
        );
        const data = await res.json();
        if (!active) return;

        if (!res.ok || data?.success === false || !data?.data?.valid) {
          throw new Error(
            tApi(t, data?.error, t("apiError.Invalid or expired invitation token"))
          );
        }

        setEmail(data?.data?.email || "");
        setTenantName(data?.data?.tenantName || "");
        setTokenStatus("valid");
      } catch (err) {
        if (!active) return;
        setTokenStatus("invalid");
        setTokenError(
          err instanceof Error
            ? err.message
            : t("apiError.Invalid or expired invitation token")
        );
      }
    })();

    return () => {
      active = false;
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
      const res = await fetch("/api/auth/setup-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, confirmPassword }),
      });
      const data = await res.json();

      if (!res.ok || data?.success === false) {
        throw new Error(
          tApi(t, data?.error, t("auth.setup.errorFallback"))
        );
      }

      setSuccess(true);
      toast.success(t("auth.setup.toastDone"));
      setTimeout(() => {
        router.push("/auth/signin");
      }, 2000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to set up your password. Please try again."
      );
      setIsSubmitting(false);
    }
  };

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
            {t("auth.setup.heading")}
          </h2>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {t("auth.setup.subheading")}
          </p>
        </div>

        {/* Validating the token */}
        {tokenStatus === "validating" && (
          <Card>
            <CardContent className="py-12">
              <div className="flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400 dark:text-gray-500" />
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {t("auth.setup.verifying")}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Invalid / expired token */}
        {tokenStatus === "invalid" && (
          <Card>
            <CardHeader className="text-center">
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 dark:bg-red-950/40">
                <XCircle className="h-6 w-6 text-red-600 dark:text-red-400" />
              </div>
              <CardTitle>{t("auth.setup.invalidTitle")}</CardTitle>
              <CardDescription>{tokenError}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                className="w-full"
                onClick={() => router.push("/auth/signin")}
              >
                {t("auth.setup.goSignIn")}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Success */}
        {tokenStatus === "valid" && success && (
          <Card>
            <CardHeader className="text-center">
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 dark:bg-green-950/40">
                <CheckCircle2 className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
              <CardTitle>{t("auth.setup.doneTitle")}</CardTitle>
              <CardDescription>
                {t("auth.setup.doneBody")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                className="w-full"
                onClick={() => router.push("/auth/signin")}
              >
                {t("auth.reset.continue")}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Password setup form */}
        {tokenStatus === "valid" && !success && (
          <Card>
            <CardHeader>
              <CardTitle>
                {tenantName ? t("auth.setup.welcome", { name: tenantName }) : t("auth.setup.createPassword")}
              </CardTitle>
              <CardDescription>
                {email
                  ? t("auth.setup.forEmail", { email })
                  : t("auth.setup.forAccount")}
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
                  <Label htmlFor="password">{t("auth.setup.password")}</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t("auth.setup.passwordPh")}
                      className="pl-10"
                      minLength={MIN_PASSWORD_LENGTH}
                      required
                    />
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {t("auth.setup.minLength", { min: MIN_PASSWORD_LENGTH })}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">{t("auth.setup.confirm")}</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                    <Input
                      id="confirmPassword"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={t("auth.setup.confirmPh")}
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
                      {t("auth.setup.submitting")}
                    </>
                  ) : (
                    t("auth.setup.submit")
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

export function SetupPasswordClient({
  initialBranding,
}: SetupPasswordClientProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-900">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400 dark:text-gray-500" />
        </div>
      }
    >
      <SetupPasswordInner initialBranding={initialBranding} />
    </Suspense>
  );
}
