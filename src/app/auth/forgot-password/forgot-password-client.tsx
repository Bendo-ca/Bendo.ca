"use client";

import { useState } from "react";
import Link from "next/link";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Loader2,
  Mail,
  AlertCircle,
  ArrowLeft,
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

interface ForgotPasswordClientProps {
  initialBranding: Branding;
}

export function ForgotPasswordClient({
  initialBranding,
}: ForgotPasswordClientProps) {
  const { t } = useLocalizationContext();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const branding = { ...DEFAULT_BRANDING, ...initialBranding };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(
          data?.error || t("auth.signup.error.generic"),
        );
        setIsLoading(false);
        return;
      }

      // Email-enumeration-safe: always show the same neutral confirmation.
      toast.success(t("auth.forgot.toast"));
      setSubmitted(true);
      setIsLoading(false);
    } catch (error) {
      console.error("Forgot password error:", error);
      setError(t("auth.forgot.error"));
      setIsLoading(false);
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
            {t("auth.forgot.heading")}
          </h2>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {t("auth.forgot.subheading")}
          </p>
        </div>

        {/* Forgot Password Form */}
        <Card>
          <CardHeader>
            <CardTitle>{t("auth.forgot.title")}</CardTitle>
            <CardDescription>
              {t("auth.forgot.description")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {submitted ? (
              <div className="space-y-4">
                <Alert>
                  <CheckCircle2 className="h-4 w-4" />
                  <AlertDescription>
                    {t("auth.forgot.sent")}
                  </AlertDescription>
                </Alert>
                <Button asChild className="w-full">
                  <Link href="/auth/signin">{t("auth.common.backToSignIn")}</Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                <div className="space-y-2">
                  <Label htmlFor="email">{t("auth.signin.email")}</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t("auth.signin.emailPlaceholder")}
                      className="pl-10"
                      required
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t("auth.forgot.sending")}
                    </>
                  ) : (
                    t("auth.forgot.send")
                  )}
                </Button>

                <div className="text-center">
                  <Link
                    href="/auth/signin"
                    className="inline-flex items-center gap-1 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    {t("auth.common.backToSignIn")}
                  </Link>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
