"use client";

import { Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertCircle,
  Shield,
  Key,
  UserX,
  Mail,
  RefreshCw,
  Home,
  ArrowLeft,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";

function AuthErrorContent() {
  const { t } = useLocalizationContext();
  const searchParams = useSearchParams();
  const router = useRouter();
  const error = searchParams.get("error");

  // Map error codes to user-friendly messages
  const getErrorDetails = (errorCode: string | null) => {
    switch (errorCode) {
      case "Configuration":
        return {
          icon: AlertCircle,
          title: t("auth.error.Configuration.title"),
          description: t("auth.error.Configuration.description"),
          suggestion: t("auth.error.Configuration.suggestion"),
          color: "red",
        };
      case "AccessDenied":
        return {
          icon: UserX,
          title: t("auth.error.AccessDenied.title"),
          description: t("auth.error.AccessDenied.description"),
          suggestion: t("auth.error.AccessDenied.suggestion"),
          color: "orange",
        };
      case "Verification":
        return {
          icon: Mail,
          title: t("auth.error.Verification.title"),
          description: t("auth.error.Verification.description"),
          suggestion: t("auth.error.Verification.suggestion"),
          color: "blue",
        };
      case "OAuthSignin":
        return {
          icon: Shield,
          title: t("auth.error.OAuthSignin.title"),
          description: t("auth.error.OAuthSignin.description"),
          suggestion: t("auth.error.OAuthSignin.suggestion"),
          color: "purple",
        };
      case "OAuthCallback":
        return {
          icon: Shield,
          title: t("auth.error.OAuthCallback.title"),
          description: t("auth.error.OAuthCallback.description"),
          suggestion: t("auth.error.OAuthCallback.suggestion"),
          color: "purple",
        };
      case "OAuthCreateAccount":
        return {
          icon: Shield,
          title: t("auth.error.OAuthCreateAccount.title"),
          description: t("auth.error.OAuthCreateAccount.description"),
          suggestion: t("auth.error.OAuthCreateAccount.suggestion"),
          color: "purple",
        };
      case "EmailCreateAccount":
        return {
          icon: Mail,
          title: t("auth.error.EmailCreateAccount.title"),
          description: t("auth.error.EmailCreateAccount.description"),
          suggestion: t("auth.error.EmailCreateAccount.suggestion"),
          color: "blue",
        };
      case "Callback":
        return {
          icon: AlertCircle,
          title: t("auth.error.Callback.title"),
          description: t("auth.error.Callback.description"),
          suggestion: t("auth.error.Callback.suggestion"),
          color: "red",
        };
      case "OAuthAccountNotLinked":
        return {
          icon: Shield,
          title: t("auth.error.OAuthAccountNotLinked.title"),
          description: t("auth.error.OAuthAccountNotLinked.description"),
          suggestion: t("auth.error.OAuthAccountNotLinked.suggestion"),
          color: "orange",
        };
      case "EmailSignin":
        return {
          icon: Mail,
          title: t("auth.error.EmailSignin.title"),
          description: t("auth.error.EmailSignin.description"),
          suggestion: t("auth.error.EmailSignin.suggestion"),
          color: "blue",
        };
      case "CredentialsSignin":
        return {
          icon: Key,
          title: t("auth.error.CredentialsSignin.title"),
          description: t("auth.error.CredentialsSignin.description"),
          suggestion: t("auth.error.CredentialsSignin.suggestion"),
          color: "red",
        };
      case "SessionRequired":
        return {
          icon: Shield,
          title: t("auth.error.SessionRequired.title"),
          description: t("auth.error.SessionRequired.description"),
          suggestion: t("auth.error.SessionRequired.suggestion"),
          color: "orange",
        };
      default:
        return {
          icon: AlertCircle,
          title: t("auth.error.default.title"),
          description: t("auth.error.default.description"),
          suggestion: t("auth.error.default.suggestion"),
          color: "red",
        };
    }
  };

  const errorDetails = getErrorDetails(error);
  const ErrorIcon = errorDetails.icon;

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background via-background to-muted/20">
      <div className="absolute right-5 top-5 z-10 sm:right-8 sm:top-7">
        <LanguageSwitcher variant="app" />
      </div>
      <Card className="max-w-lg w-full shadow-xl">
        <CardHeader className="text-center pb-4">
          <div className="mx-auto mb-4 relative">
            <div className={`absolute inset-0 bg-${errorDetails.color}-500/20 blur-2xl rounded-full`} />
            <div className={`relative bg-${errorDetails.color}-500/10 p-4 rounded-full inline-block`}>
              <ErrorIcon className={`size-12 text-${errorDetails.color}-600`} />
            </div>
          </div>
          <CardTitle className="text-2xl md:text-3xl font-bold">
            {errorDetails.title}
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Error Alert */}
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>{t("auth.error.whatHappened")}</AlertTitle>
            <AlertDescription className="mt-2">
              {errorDetails.description}
            </AlertDescription>
          </Alert>

          {/* Suggestion */}
          <div className="bg-muted/50 rounded-lg p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none">
            <p className="text-sm font-medium mb-2">{t("auth.error.whatToDo")}</p>
            <p className="text-sm text-muted-foreground">
              {errorDetails.suggestion}
            </p>
          </div>

          {/* Error Code (for debugging) */}
          {error && (
            <div className="text-center text-xs text-muted-foreground">
              <p>{t("auth.error.code")} <code className="font-mono bg-muted px-2 py-1 rounded">{error}</code></p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3">
            <Button
              onClick={() => router.push("/auth/signin")}
              className="w-full gap-2"
              size="lg"
            >
              <RefreshCw className="size-4" />
              {t("auth.error.tryAgain")}
            </Button>

            <div className="grid grid-cols-2 gap-3">
              <Button
                onClick={() => router.back()}
                variant="outline"
                className="gap-2"
              >
                <ArrowLeft className="size-4" />
                {t("auth.error.back")}
              </Button>
              <Button
                onClick={() => router.push("/")}
                variant="outline"
                className="gap-2"
              >
                <Home className="size-4" />
                {t("auth.error.home")}
              </Button>
            </div>
          </div>

          {/* Additional Help */}
          <div className="pt-4 border-t border-border/50 text-center">
            <p className="text-xs text-muted-foreground mb-3">
              {t("auth.error.moreHelp")}
            </p>
            <div className="flex flex-col sm:flex-row gap-2 justify-center">
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="text-xs"
              >
                <a href="/auth/forgot-password">{t("auth.error.reset")}</a>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="text-xs"
              >
                <a href="/auth/signup">{t("auth.error.create")}</a>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="text-xs"
              >
                <a href="mailto:support@bendo.ca">{t("auth.error.support")}</a>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AuthErrorPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      }
    >
      <AuthErrorContent />
    </Suspense>
  );
}

