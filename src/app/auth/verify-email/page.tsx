"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { tApi } from "@/lib/i18n/api-messages";
import { Loader2, CheckCircle2, XCircle, Mail } from "lucide-react";

type Status = "validating" | "ready" | "confirming" | "success" | "error";

function VerifyEmailInner() {
  const { t } = useLocalizationContext();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [status, setStatus] = useState<Status>("validating");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  // Validate the token on load.
  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage(t("auth.verify.noToken"));
      return;
    }

    (async () => {
      try {
        const res = await fetch(
          `/api/user/confirm-email-verification?token=${encodeURIComponent(token)}`
        );
        const data = await res.json();
        if (!res.ok || data?.success === false) {
          throw new Error(tApi(t, data?.error, t("auth.verify.invalidLink")));
        }
        setEmail(data?.data?.email || "");
        setStatus("ready");
      } catch (err) {
        setStatus("error");
        setMessage(
          err instanceof Error ? err.message : t("auth.verify.invalidLink")
        );
      }
    })();
  }, [token]);

  const handleConfirm = async () => {
    setStatus("confirming");
    try {
      const res = await fetch("/api/user/confirm-email-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok || data?.success === false) {
        throw new Error(tApi(t, data?.error, t("auth.verify.failed")));
      }
      setStatus("success");
      setMessage(t("auth.verify.success"));
    } catch (err) {
      setStatus("error");
      setMessage(
        err instanceof Error ? err.message : t("auth.verify.failed")
      );
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="absolute right-5 top-5 z-10 sm:right-8 sm:top-7">
        <LanguageSwitcher variant="app" />
      </div>
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            {status === "success" ? (
              <CheckCircle2 className="h-6 w-6 text-green-600" />
            ) : status === "error" ? (
              <XCircle className="h-6 w-6 text-red-600" />
            ) : (
              <Mail className="h-6 w-6 text-primary" />
            )}
          </div>
          <CardTitle>{t("auth.verify.title")}</CardTitle>
          <CardDescription>
            {status === "validating" && t("auth.verify.validating")}
            {status === "ready" && t("auth.verify.ready", { email })}
            {status === "confirming" && t("auth.verify.confirming")}
            {(status === "success" || status === "error") && message}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {status === "validating" && (
            <div className="flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {status === "ready" && (
            <Button className="w-full" onClick={handleConfirm}>
              {t("auth.verify.button", { email })}
            </Button>
          )}

          {status === "confirming" && (
            <Button className="w-full" disabled>
              <Loader2 className="h-4 w-4 animate-spin" />
              {t("auth.verify.busy")}
            </Button>
          )}

          {status === "success" && (
            <Button className="w-full" asChild>
              <Link href="/dashboard/settings/security">
                {t("auth.verify.backToSecurity")}
              </Link>
            </Button>
          )}

          {status === "error" && (
            <Button variant="outline" className="w-full" asChild>
              <Link href="/dashboard/settings/security">
                {t("auth.verify.backToSecurity")}
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <VerifyEmailInner />
    </Suspense>
  );
}
