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
      return "Enter your first and last name to continue.";
    if (target === 2 && (!isEmail(form.email.trim()) || !form.phone.trim()))
      return "Enter a valid email address and phone number.";
    if (target === 3 && form.password.length < 6)
      return "Choose a password with at least 6 characters.";
    if (target === 3 && form.password !== form.confirmPassword)
      return "Your passwords do not match.";
    if (role === "tenant" && target === 4) {
      const age = ageFromDob(form.dateOfBirth);
      if (age === null || age < 18 || age > 120)
        return "Enter a valid date of birth. Tenant applicants must be 18 or older.";
    }
    if (role === "tenant" && target === 5) {
      if (
        !form.employer.trim() ||
        !form.position.trim() ||
        !form.income ||
        !form.employmentStartDate
      )
        return "Complete your employment details to continue.";
      if (Number(form.income) < 0 || Number.isNaN(Number(form.income)))
        return "Enter a valid annual income.";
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
      setError(
        "Vous devez accepter les conditions d'utilisation et la politique de confidentialité. / You must accept the Terms of Service and the Privacy Policy.",
      );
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
            "Something went wrong. Please try again.",
        );
        return;
      }
      setSubmitted(true);
    } catch (requestError) {
      console.error("Sign up error:", requestError);
      setError("An error occurred while creating your account.");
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
                  ? "You&apos;re ready to find a home"
                  : "Your account request was received"}
              </CardTitle>
              <CardDescription>
                {tenant
                  ? `Thanks, ${form.firstName || "there"}. Browse available rentals and apply to the home that fits you.`
                  : `Thanks, ${form.firstName || "there"}. An administrator will review your owner account.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {tenant ? (
                <>
                  <Button asChild className="w-full">
                    <Link href="/properties">
                      Browse available listings{" "}
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                  <p className="text-center text-sm leading-6 text-gray-600 dark:text-gray-400">
                    After your application clears screening and the landlord or
                    property manager accepts it, you&apos;ll be able to sign in
                    to your tenant portal.
                  </p>
                </>
              ) : (
                <>
                  <p className="rounded-xl bg-blue-50 px-4 py-3 text-center text-sm leading-6 text-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
                    You will receive an email as soon as an administrator has
                    reviewed your account. Once it is approved you can sign in
                    and {marketplace
                      ? "add your properties with photos and prices, and submit them for publication."
                      : "add your properties, invite your tenants and set up their leases."}
                  </p>
                  <Button asChild variant="outline" className="w-full">
                    <Link href="/auth/signin">Go to sign in</Link>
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
  const stepTitle =
    step === 1
      ? "What should we call you?"
      : step === 2
        ? "How can we reach you?"
        : step === 3
          ? "Secure your account"
          : step === 4
            ? "A little more about you"
            : step === 5
              ? "Tell us about your employment"
              : "Optional emergency contact";
  const stepDescription =
    step === 1
      ? "Start with your first and last name. We’ll take it one step at a time."
      : step === 2
        ? "We’ll use these details for your account and important updates."
        : step === 3
          ? "Choose a password you’ll use to sign in."
          : step === 4
            ? "This helps us confirm your tenant application."
            : step === 5
              ? "This information is included with your rental application."
              : "Add someone we can contact if there is an emergency.";

  return (
    <div className={pageClass}>
      <div className="w-full max-w-xl space-y-7">
        {!role ? (
          <>
            <div className="text-center">
              <h1 className="text-3xl font-extrabold text-gray-900 dark:text-gray-100">
                How will you use the platform?
              </h1>
              <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                Choose the experience that fits you. You can complete your
                details in a few focused steps.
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
                  Landlord or Property Manager
                </h2>
                <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-400">
                  {marketplace
                    ? "Create an owner account, list your properties and manage your residents. An administrator approves each new account."
                    : "Create an owner account to manage your properties, leases, rent and residents. An administrator approves each new account."}
                </p>
                <span className="mt-5 inline-flex items-center text-sm font-semibold text-blue-600">
                  Get started <ArrowRight className="ml-1 h-4 w-4" />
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
                  Leasing Agent
                </h2>
                <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-400">
                  Your landlord or property manager provisions your branded
                  Bendo Leasing login and assigned workspace.
                </p>
                <span className="mt-5 inline-flex items-center text-sm font-semibold text-violet-600">
                  Sign in to Leasing <ArrowRight className="ml-1 h-4 w-4" />
                </span>
              </Link>
              <Link
                href="/properties"
                className="rounded-2xl border border-gray-200 bg-white p-6 text-left shadow-sm transition hover:border-green-500 hover:shadow-md dark:border-gray-700 dark:bg-gray-950"
              >
                <UserRound className="h-8 w-8 text-green-500" />
                <h2 className="mt-5 text-lg font-bold text-gray-900 dark:text-gray-100">
                  Tenant
                </h2>
                <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-400">
                  Browse available rentals first. Your tenant account and
                  application are created when you apply for a home.
                </p>
                <span className="mt-5 inline-flex items-center text-sm font-semibold text-green-600">
                  Browse rentals <ArrowRight className="ml-1 h-4 w-4" />
                </span>
              </Link>
                </>
              )}
            </div>
            {!marketplace && (
              <p className="text-center text-sm leading-6 text-gray-600 dark:text-gray-400">
                Tenant? Your landlord invites you by email. Follow the link in
                that email to choose your password, then{" "}
                <Link href="/auth/signin" className="font-semibold text-blue-600 hover:underline">
                  sign in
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
                  ? "Tenant application"
                  : "Create your owner account"}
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
                      Step {step} of {totalSteps}
                    </span>
                    <span>{progress}% complete</span>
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
                        {field("firstName", "First name", {
                          placeholder: "Jane",
                          autoFocus: true,
                        })}
                        {field("lastName", "Last name", { placeholder: "Doe" })}
                      </div>
                    )}
                    {step === 2 && (
                      <>
                        {field("email", "Email address", {
                          type: "email",
                          placeholder: "jane@example.com",
                          autoFocus: true,
                        })}
                        {field("phone", "Phone number", {
                          type: "tel",
                          placeholder: "(555) 123-4567",
                        })}
                      </>
                    )}
                    {step === 3 && (
                      <>
                        {field("password", "Password", {
                          type: "password",
                          placeholder: "At least 6 characters",
                          autoFocus: true,
                        })}
                        {field("confirmPassword", "Confirm password", {
                          type: "password",
                          placeholder: "Re-enter your password",
                        })}
                      </>
                    )}
                    {role === "tenant" &&
                      step === 4 &&
                      field("dateOfBirth", "Date of birth", {
                        type: "date",
                        autoFocus: true,
                      })}
                    {role === "tenant" && step === 5 && (
                      <>
                        <div className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                          <Briefcase className="h-4 w-4 text-blue-500" />
                          Employment details
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {field("employer", "Employer", {
                            placeholder: "Acme Inc.",
                            autoFocus: true,
                          })}
                          {field("position", "Position", {
                            placeholder: "Software engineer",
                          })}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {field("income", "Annual income", {
                            type: "number",
                            min: "0",
                            placeholder: "60000",
                          })}
                          {field("employmentStartDate", "Start date", {
                            type: "date",
                          })}
                        </div>
                      </>
                    )}
                    {role === "tenant" && step === 6 && (
                      <>
                        <div className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                          <Phone className="h-4 w-4 text-blue-500" />
                          Emergency contact{" "}
                          <span className="font-normal text-gray-400">
                            (optional)
                          </span>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {field("emergencyName", "Name", {
                            placeholder: "John Doe",
                            autoFocus: true,
                          })}
                          {field("emergencyRelationship", "Relationship", {
                            placeholder: "Sibling",
                          })}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {field("emergencyPhone", "Phone number", {
                            type: "tel",
                            placeholder: "(555) 987-6543",
                          })}
                          {field("emergencyEmail", "Email address", {
                            type: "email",
                            placeholder: "john@example.com",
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
                        J&apos;ai lu et j&apos;accepte les{" "}
                        <Link
                          href="/terms-of-service"
                          target="_blank"
                          className="underline"
                        >
                          conditions d&apos;utilisation
                        </Link>{" "}
                        et la{" "}
                        <Link
                          href="/privacy-policy"
                          target="_blank"
                          className="underline"
                        >
                          politique de confidentialité
                        </Link>
                        , y compris la collecte et l&apos;utilisation de mes
                        renseignements personnels qui y sont décrites. /{" "}
                        <span className="text-muted-foreground">
                          I have read and accept the Terms of Service and the
                          Privacy Policy.
                        </span>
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
                      Back
                    </Button>
                    {step === totalSteps ? (
                      <Button type="submit" disabled={isLoading}>
                        {isLoading ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Creating account...
                          </>
                        ) : role === "tenant" ? (
                          "Submit application"
                        ) : (
                          "Request my owner account"
                        )}
                      </Button>
                    ) : (
                      <Button type="button" onClick={nextStep}>
                        Continue <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>
          </>
        )}
        <p className="text-center text-sm text-gray-600 dark:text-gray-400">
          Already have an account?{" "}
          <Link
            href="/auth/signin"
            className="font-medium text-primary hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
