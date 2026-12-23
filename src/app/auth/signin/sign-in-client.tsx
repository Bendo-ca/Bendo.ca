"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "@/lib/auth-client";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { safeCallbackUrl } from "@/lib/safe-callback-url";
import Link from "next/link";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Loader2,
  Mail,
  Lock,
  AlertCircle,
  Copy,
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

// One-click logins for the public showcase deployment. These are real, fully
// privileged accounts, so the passwords are never hardcoded here — they are
// supplied per-deployment and an unset password simply drops that row. On a
// customer deployment NEXT_PUBLIC_DEMO_MODE is unset, so the list is empty and
// the panel does not render at all.
const DEMO_ACCOUNTS =
  process.env.NEXT_PUBLIC_DEMO_MODE === "true"
    ? [
        {
          label: "Admin",
          email: "admin@bendo.ca",
          password: process.env.NEXT_PUBLIC_DEMO_ADMIN_PASSWORD,
        },
        {
          label: "Manager",
          email: "manager@bendo.ca",
          password: process.env.NEXT_PUBLIC_DEMO_MANAGER_PASSWORD,
        },
        {
          label: "Tenant",
          email: "tenant@bendo.ca",
          password: process.env.NEXT_PUBLIC_DEMO_TENANT_PASSWORD,
        },
      ].filter(
        (account): account is { label: string; email: string; password: string } =>
          Boolean(account.password)
      )
    : [];

/**
 * Whether a sign-in failure came from the account-status gate rather than from
 * a wrong password. Only these may be shown — everything else collapses into
 * the generic message so the form never confirms that an address is
 * registered.
 *
 * Le serveur (better-auth.ts) répond en anglais : on reconnaît chaque message par son début et on
 * affiche sa version dans la langue de la personne. Un message inconnu reste générique.
 */
const ACCOUNT_STATUS_MESSAGES: Array<[prefix: string, key: string]> = [
  ["Account not found", "auth.signin.status.notFound"],
  ["Account is deactivated", "auth.signin.status.deactivated"],
  ["Account is temporarily locked", "auth.signin.status.locked"],
  ["Account is blocked", "auth.signin.status.blocked"],
  ["Your account is pending approval", "auth.signin.status.ownerPending"],
  ["Your account request was not approved", "auth.signin.status.ownerRejected"],
  ["Your application", "auth.signin.status.tenantPending"],
  ["Your tenancy", "auth.signin.status.tenantRejected"],
];

function accountStatusKey(message: string): string | null {
  return ACCOUNT_STATUS_MESSAGES.find(([prefix]) => message.startsWith(prefix))?.[1] ?? null;
}

interface SignInClientProps {
  initialBranding: Branding;
  /**
   * Set when the marketing header and footer are rendered around this form.
   * The card then stops claiming the full viewport and drops its own
   * background — otherwise it adds a screen's worth of height below a header
   * that is already on the page, and its grey sits in a visible band against
   * the marketing canvas.
   */
  withSiteChrome?: boolean;
}

export function SignInClient({
  initialBranding,
  withSiteChrome = false,
}: SignInClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLocalizationContext();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const branding = { ...DEFAULT_BRANDING, ...initialBranding };

  // Read synchronously from the router rather than from window.location in an
  // effect: the effect left a first-render window where a fast submit (password
  // manager + Enter) still used the "/dashboard" placeholder. The query value
  // is attacker-mintable, so only a same-origin path survives — anything else
  // falls back to the dashboard rather than turning sign-in into an open
  // redirect.
  const callbackUrl = safeCallbackUrl(searchParams.get("callbackUrl"));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
        callbackUrl,
      });

      if (result?.error) {
        // The sign-in gate in better-auth.ts throws a message written for the
        // person reading it ("Account is deactivated"), so show it as-is. A
        // 429 from the rate limiter gets its own wording — telling someone
        // with the right password "Invalid email or password" sends them to
        // reset it for nothing. Only a bad email/password pair falls through
        // to the generic wording, which is deliberate: it must not reveal
        // whether the account exists.
        const statusKey = accountStatusKey(result.error);
        setError(
          result.status === 429
            ? t("auth.signin.error.rateLimited")
            : statusKey
              ? t(statusKey)
              : t("auth.signin.error.invalid"),
        );
        setIsLoading(false);
      } else if (result?.ok) {
        router.replace(result.url || callbackUrl);
        router.refresh();
      }
    } catch (error) {
      console.error("Sign in error:", error);
      setError(t("auth.signin.error.generic"));
      setIsLoading(false);
    }
  };

  const handleDemoCredentials = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
  };

  return (
    <div
      className={
        withSiteChrome
          ? "flex flex-1 items-center justify-center py-12 px-4 sm:px-6 lg:px-8"
          : "min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 py-12 px-4 sm:px-6 lg:px-8"
      }
    >
      <div className="max-w-lg w-full space-y-8">
        {/* Header */}
        <div className="text-center">
          <h2 className="text-3xl font-extrabold text-gray-900 dark:text-gray-100">
            {t("auth.signin.heading")}
          </h2>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {t("auth.signin.subheading")}
          </p>
        </div>

        {/* Sign In Form */}
        <Card>
          <CardHeader>
            <CardTitle>{t("auth.signin.welcome")}</CardTitle>
            <CardDescription>
              {t("auth.signin.credentials")}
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

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">{t("auth.signin.password")}</Label>
                  <a
                    href="/auth/forgot-password"
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    {t("auth.signin.forgot")}
                  </a>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("auth.signin.passwordPlaceholder")}
                    className="pl-10"
                    required
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {t("auth.signin.submitting")}
                  </>
                ) : (
                  t("auth.signin.submit")
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Sign up prompt */}
        <p className="text-center text-sm text-gray-600 dark:text-gray-400">
          {t("auth.signin.newHere")}{" "}
          <Link
            href="/auth/signup"
            className="font-medium text-primary hover:underline"
          >
            {t("auth.signin.createAccount")}
          </Link>
        </p>

        {/* Demo Credentials — showcase deployments only, see DEMO_ACCOUNTS */}
        {DEMO_ACCOUNTS.length > 0 && (
          <Card className="bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800">
            <CardContent>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
                {t("auth.signin.demoTitle")}
              </h3>
              <div className="space-y-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <div
                    key={account.email}
                    className="flex items-center justify-between bg-white dark:bg-gray-800 rounded-lg px-3 py-1 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:shadow-none border border-transparent hover:border-blue-300 dark:hover:border-blue-600 transition-colors gap-2"
                  >
                    <div className="flex items-center gap-2 sm:gap-4 flex-1 min-w-0 overflow-hidden">
                      <span className="text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300 w-16 sm:w-20 shrink-0">
                        {account.label}
                      </span>
                      <span className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 truncate">
                        {account.email}
                      </span>
                      <span className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 hidden sm:inline shrink-0">
                        {account.password}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        handleDemoCredentials(account.email, account.password)
                      }
                      className="h-8 w-8 p-0 hover:bg-blue-100 dark:hover:bg-blue-900/30 shrink-0"
                    >
                      <Copy className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
