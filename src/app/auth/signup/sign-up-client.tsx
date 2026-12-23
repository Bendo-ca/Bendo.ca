"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Loader2,
  Phone,
  UserRound,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";

interface Branding {
  logoLight: string;
  logoDark: string;
  favicon: string;
  primaryColor: string;
  secondaryColor: string;
  companyName: string;
}
interface SignUpClientProps {
  initialBranding: Branding;
  withSiteChrome?: boolean;
  /** MARKETPLACE_ENABLED côté serveur. Éteint par défaut : seul le propriétaire s'inscrit ici. */
  marketplace?: boolean;
}
type VisitorRole = "tenant" | "manager";
interface FormState {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  dateOfBirth: string;
  employer: string;
  position: string;
  income: string;
  employmentStartDate: string;
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
  emergencyEmail: string;
}
const INITIAL_FORM: FormState = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
  dateOfBirth: "",
  employer: "",
  position: "",
  income: "",
  employmentStartDate: "",
  emergencyName: "",
  emergencyRelationship: "",
  emergencyPhone: "",
  emergencyEmail: "",
};

const ageFromDob = (value: string): number | null => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : (Date.now() - date.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
};
const isEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value);

export function SignUpClient({
  initialBranding,
  withSiteChrome = false,
  marketplace = false,
}: SignUpClientProps) {
  const { t } = useLocalizationContext();
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [role, setRole] = useState<VisitorRole | null>(null);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const nameAutoAdvanced = useRef(false);
  const totalSteps = role === "tenant" ? 6 : 3;
  const progress = role ? Math.round((step / totalSteps) * 100) : 0;

  const update =
    (field: keyof FormState) =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      setError("");
    };
  useEffect(() => {
    if (
      role &&
      step === 1 &&
      !nameAutoAdvanced.current &&
      form.firstName.trim() &&
      form.lastName.trim()
    ) {
      nameAutoAdvanced.current = true;
      setStep(2);
    }
  }, [form.firstName, form.lastName, role, step]);
  const startRole = (nextRole: VisitorRole) => {
    setRole(nextRole);
    setStep(1);
    setError("");
    nameAutoAdvanced.current = false;
  };
  const validateStep = (target: number): string | null => {
    if (target === 1 && (!form.firstName.trim() || !form.lastName.trim()))
      return t("auth.signup.validate.name");
    if (target === 2 && (!isEmail(form.email.trim()) || !form.phone.trim()))
      return t("auth.signup.validate.contact");
    if (target === 3 && form.password.length < 6)
      return t("auth.signup.validate.passwordLength");
    if (target === 3 && form.password !== form.confirmPassword)
      return t("auth.signup.validate.passwordMatch");
    if (role === "tenant" && target === 4) {
      const age = ageFromDob(form.dateOfBirth);
      if (age === null || age < 18 || age > 120)
        return t("auth.signup.validate.dob");
    }
    if (role === "tenant" && target === 5) {
      if (
        !form.employer.trim() ||
        !form.position.trim() ||
        !form.income ||
        !form.employmentStartDate
      )
        return t("auth.signup.validate.employment");
      if (Number(form.income) < 0 || Number.isNaN(Number(form.income)))
        return t("auth.signup.validate.income");
    }
    return null;
  };
  const nextStep = () => {
    const message = validateStep(step);
    if (message) {
      setError(message);
      return;
    }
    setStep((current) => Math.min(current + 1, totalSteps));
  };
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationError = Array.from({ length: totalSteps }, (_, index) =>
      validateStep(index + 1),
    ).find(Boolean);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!acceptTerms) {
      setError(t("auth.signup.validate.terms"));
      return;
    }
    setIsLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          acceptTerms: true,
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          password: form.password,
          ...(role === "tenant"
            ? {
                dateOfBirth: form.dateOfBirth,
                employmentInfo: {
                  employer: form.employer.trim(),
                  position: form.position.trim(),
                  income: Number(form.income),
                  startDate: form.employmentStartDate,
                },
                emergencyContact: form.emergencyName.trim()
                  ? {
                      name: form.emergencyName.trim(),
                      relationship:
                        form.emergencyRelationship.trim() || undefined,
                      phone: form.emergencyPhone.trim() || undefined,
                      email: form.emergencyEmail.trim() || undefined,
                    }
                  : undefined,
              }
            : {}),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(
          payload?.error ||
            payload?.message ||
            t("auth.signup.error.generic"),
        );
        return;
      }
      setSubmitted(true);
    } catch (requestError) {
      console.error("Sign up error:", requestError);
      setError(t("auth.signup.error.create"));
    } finally {
      setIsLoading(false);
    }
  };

  const pageClass = withSiteChrome
    ? "flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8"
    : "flex min-h-screen items-center justify-center bg-gray-50 px-4 py-12 dark:bg-gray-900 sm:px-6 lg:px-8";
  if (submitted) {
    const tenant = role === "tenant";
    return (
      <div className={pageClass}>
        <div className="w-full max-w-lg">
          <Card>
            <CardHeader className="text-center">
              <div className="mb-2 flex justify-center">
                <CheckCircle2 className="h-12 w-12 text-green-500" />
              </div>
              <CardTitle>
                {tenant
                  ? t("auth.signup.done.tenantTitle")
                  : t("auth.signup.done.ownerTitle")}
              </CardTitle>
              <CardDescription>
                {tenant
                  ? t("auth.signup.done.tenantBody", { name: form.firstName || t("auth.signup.done.thereName") })
                  : t("auth.signup.done.ownerBody", { name: form.firstName || t("auth.signup.done.thereName") })}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {tenant ? (
                <>
                  <Button asChild className="w-full">
                    <Link href="/properties">
                      {t("auth.signup.done.browse")}{" "}
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                  <p className="text-center text-sm leading-6 text-gray-600 dark:text-gray-400">
                    {t("auth.signup.done.tenantNote")}
                  </p>
                </>
              ) : (
                <>
                  <p className="rounded-xl bg-blue-50 px-4 py-3 text-center text-sm leading-6 text-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
                    {marketplace
                      ? t("auth.signup.done.ownerNoteMarketplace")
                      : t("auth.signup.done.ownerNote")}
                  </p>
                  <Button asChild variant="outline" className="w-full">
                    <Link href="/auth/signin">{t("auth.signup.done.signIn")}</Link>
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }
  const field = (
    id: keyof FormState,
    label: string,
    options: React.ComponentProps<typeof Input> = {},
  ) => (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={form[id]} onChange={update(id)} {...options} />
    </div>
  );
  const stepTitle = t(`auth.signup.step${Math.min(Math.max(step, 1), 6)}.title`);
  const stepDescription = t(`auth.signup.step${Math.min(Math.max(step, 1), 6)}.desc`);

  return (
    <div className={pageClass}>
      <div className="w-full max-w-xl space-y-7">
        {!role ? (
          <>
            <div className="text-center">
              <h1 className="text-3xl font-extrabold text-gray-900 dark:text-gray-100">
                {t("auth.signup.how.title")}
              </h1>
              <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                {t("auth.signup.how.desc")}
              </p>
            </div>
            <div className={marketplace ? "grid gap-4 sm:grid-cols-3" : "grid gap-4"}>
              <button
                type="button"
                onClick={() => startRole("manager")}
                className="rounded-2xl border border-gray-200 bg-white p-6 text-left shadow-sm transition hover:border-blue-500 hover:shadow-md dark:border-gray-700 dark:bg-gray-950"
              >
                <Building2 className="h-8 w-8 text-blue-500" />
                <h2 className="mt-5 text-lg font-bold text-gray-900 dark:text-gray-100">
                  {t("auth.signup.owner.title")}
                </h2>
                <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-400">
                  {marketplace
                    ? t("auth.signup.owner.descMarketplace")
                    : t("auth.signup.owner.desc")}
                </p>
                <span className="mt-5 inline-flex items-center text-sm font-semibold text-blue-600">
                  {t("auth.signup.owner.cta")} <ArrowRight className="ml-1 h-4 w-4" />
                </span>
              </button>
              {marketplace && (
                <>
              <Link
                href="/auth/signin"
                className="rounded-2xl border border-gray-200 bg-white p-6 text-left shadow-sm transition hover:border-violet-500 hover:shadow-md dark:border-gray-700 dark:bg-gray-950"
              >
                <Briefcase className="h-8 w-8 text-violet-500" />
                <h2 className="mt-5 text-lg font-bold text-gray-900 dark:text-gray-100">
                  {t("auth.signup.agent.title")}
                </h2>
                <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-400">
                  {t("auth.signup.agent.desc")}
                </p>
                <span className="mt-5 inline-flex items-center text-sm font-semibold text-violet-600">
                  {t("auth.signup.agent.cta")} <ArrowRight className="ml-1 h-4 w-4" />
                </span>
              </Link>
              <Link
                href="/properties"
                className="rounded-2xl border border-gray-200 bg-white p-6 text-left shadow-sm transition hover:border-green-500 hover:shadow-md dark:border-gray-700 dark:bg-gray-950"
              >
                <UserRound className="h-8 w-8 text-green-500" />
                <h2 className="mt-5 text-lg font-bold text-gray-900 dark:text-gray-100">
                  {t("auth.signup.tenant.title")}
                </h2>
                <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-400">
                  {t("auth.signup.tenant.desc")}
                </p>
                <span className="mt-5 inline-flex items-center text-sm font-semibold text-green-600">
                  {t("auth.signup.tenant.cta")} <ArrowRight className="ml-1 h-4 w-4" />
                </span>
              </Link>
                </>
              )}
            </div>
            {!marketplace && (
              <p className="text-center text-sm leading-6 text-gray-600 dark:text-gray-400">
                {t("auth.signup.tenantInvite.before")}{" "}
                <Link href="/auth/signin" className="font-semibold text-blue-600 hover:underline">
                  {t("auth.signup.tenantInvite.link")}
                </Link>
                .
              </p>
            )}
          </>
        ) : (
          <>
            <div className="text-center">
              <p className="text-sm font-semibold text-blue-600">
                {role === "tenant"
                  ? t("auth.signup.form.tenantEyebrow")
                  : t("auth.signup.form.ownerEyebrow")}
              </p>
              <h1 className="mt-1 text-3xl font-extrabold text-gray-900 dark:text-gray-100">
                {stepTitle}
              </h1>
              <p className="mx-auto mt-2 max-w-md text-sm text-gray-600 dark:text-gray-400">
                {stepDescription}
              </p>
            </div>
            <Card>
              <CardContent className="pt-6">
                <div className="mb-7">
                  <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
                    <span>
                      {t("auth.signup.form.stepOf", { step, total: totalSteps })}
                    </span>
                    <span>{t("auth.signup.form.percent", { percent: progress })}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      className="h-full rounded-full bg-blue-500 transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
                <form onSubmit={handleSubmit} className="space-y-6">
                  {error && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}
                  <div className="space-y-4">
                    {step === 1 && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        {field("firstName", t("auth.signup.field.firstName"), {
                          placeholder: t("auth.signup.field.firstNamePh"),
                          autoFocus: true,
                        })}
                        {field("lastName", t("auth.signup.field.lastName"), { placeholder: t("auth.signup.field.lastNamePh") })}
                      </div>
                    )}
                    {step === 2 && (
                      <>
                        {field("email", t("auth.signup.field.email"), {
                          type: "email",
                          placeholder: t("auth.signup.field.emailPh"),
                          autoFocus: true,
                        })}
                        {field("phone", t("auth.signup.field.phone"), {
                          type: "tel",
                          placeholder: t("auth.signup.field.phonePh"),
                        })}
                      </>
                    )}
                    {step === 3 && (
                      <>
                        {field("password", t("auth.signup.field.password"), {
                          type: "password",
                          placeholder: t("auth.signup.field.passwordPh"),
                          autoFocus: true,
                        })}
                        {field("confirmPassword", t("auth.signup.field.confirmPassword"), {
                          type: "password",
                          placeholder: t("auth.signup.field.confirmPasswordPh"),
                        })}
                      </>
                    )}
                    {role === "tenant" &&
                      step === 4 &&
                      field("dateOfBirth", t("auth.signup.field.dob"), {
                        type: "date",
                        autoFocus: true,
                      })}
                    {role === "tenant" && step === 5 && (
                      <>
                        <div className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                          <Briefcase className="h-4 w-4 text-blue-500" />
                          {t("auth.signup.employment.title")}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {field("employer", t("auth.signup.field.employer"), {
                            placeholder: t("auth.signup.field.employerPh"),
                            autoFocus: true,
                          })}
                          {field("position", t("auth.signup.field.position"), {
                            placeholder: t("auth.signup.field.positionPh"),
                          })}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {field("income", t("auth.signup.field.income"), {
                            type: "number",
                            min: "0",
                            placeholder: "60000",
                          })}
                          {field("employmentStartDate", t("auth.signup.field.startDate"), {
                            type: "date",
                          })}
                        </div>
                      </>
                    )}
                    {role === "tenant" && step === 6 && (
                      <>
                        <div className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                          <Phone className="h-4 w-4 text-blue-500" />
                          {t("auth.signup.emergency.title")}{" "}
                          <span className="font-normal text-gray-400">
                            {t("auth.signup.emergency.optional")}
                          </span>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {field("emergencyName", t("auth.signup.field.emergencyName"), {
                            placeholder: t("auth.signup.field.emergencyNamePh"),
                            autoFocus: true,
                          })}
                          {field("emergencyRelationship", t("auth.signup.field.relationship"), {
                            placeholder: t("auth.signup.field.relationshipPh"),
                          })}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {field("emergencyPhone", t("auth.signup.field.phone"), {
                            type: "tel",
                            placeholder: t("auth.signup.field.emergencyPhonePh"),
                          })}
                          {field("emergencyEmail", t("auth.signup.field.email"), {
                            type: "email",
                            placeholder: t("auth.signup.field.emergencyEmailPh"),
                          })}
                        </div>
                      </>
                    )}
                  </div>
                  {step === totalSteps && (
                    <label
                      htmlFor="acceptTerms"
                      className="flex items-start gap-3 rounded-md border p-3 text-sm"
                    >
                      <input
                        id="acceptTerms"
                        type="checkbox"
                        className="mt-1 h-4 w-4 shrink-0"
                        checked={acceptTerms}
                        onChange={(event) => {
                          setAcceptTerms(event.target.checked);
                          setError("");
                        }}
                      />
                      <span>
                        {t("auth.signup.terms.lead")}{" "}
                        <Link
                          href="/terms-of-service"
                          target="_blank"
                          className="underline"
                        >
                          {t("auth.signup.terms.terms")}
                        </Link>{" "}
                        {t("auth.signup.terms.and")}{" "}
                        <Link
                          href="/privacy-policy"
                          target="_blank"
                          className="underline"
                        >
                          {t("auth.signup.terms.privacy")}
                        </Link>
                        {t("auth.signup.terms.tail")}
                      </span>
                    </label>
                  )}
                  <div className="flex items-center justify-between gap-3 border-t pt-5">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setError("");
                        if (step === 1) {
                          setRole(null);
                          setStep(0);
                        } else setStep((current) => current - 1);
                      }}
                    >
                      <ArrowLeft className="mr-2 h-4 w-4" />
                      {t("auth.signup.back")}
                    </Button>
                    {step === totalSteps ? (
                      <Button type="submit" disabled={isLoading}>
                        {isLoading ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            {t("auth.signup.creating")}
                          </>
                        ) : role === "tenant" ? (
                          t("auth.signup.submitTenant")
                        ) : (
                          t("auth.signup.submitOwner")
                        )}
                      </Button>
                    ) : (
                      <Button type="button" onClick={nextStep}>
                        {t("auth.signup.continue")} <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>
          </>
        )}
        <p className="text-center text-sm text-gray-600 dark:text-gray-400">
          {t("auth.signup.haveAccount")}{" "}
          <Link
            href="/auth/signin"
            className="font-medium text-primary hover:underline"
          >
            {t("auth.signup.signIn")}
          </Link>
        </p>
      </div>
    </div>
  );
}
