"use client";

import { useState } from "react";
import Image from "next/image";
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
  AlertCircle,
  CheckCircle2,
  User as UserIcon,
  Briefcase,
  Phone,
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
  companyName: "PropertyPro",
};

interface SignUpClientProps {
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

// Years between an ISO date string and now (fractional). Returns null if unparseable.
const ageFromDob = (value: string): number | null => {
  const date = new Date(value);
  if (isNaN(date.getTime())) return null;
  return (Date.now() - date.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
};

export function SignUpClient({
  initialBranding,
  withSiteChrome = false,
}: SignUpClientProps) {
  const [accountType, setAccountType] = useState<"LANDLORD" | "TENANT">("LANDLORD");
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [idDocumentUrl, setIdDocumentUrl] = useState<string>("");
  const [isUploadingDoc, setIsUploadingDoc] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const branding = { ...DEFAULT_BRANDING, ...initialBranding };

  const update =
    (field: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement>): void =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingDoc(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      const uploadedUrl = data?.url || data?.data?.url;
      if (uploadedUrl) {
        setIdDocumentUrl(uploadedUrl);
      }
    } catch (err) {
      console.error("Erreur lors de l'upload du document:", err);
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const validate = (): string | null => {
    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      !form.email.trim() ||
      !form.password
    ) {
      return "Veuillez remplir tous les champs obligatoires du compte.";
    }
    if (form.password.length < 6) {
      return "Le mot de passe doit comporter au moins 6 caractères.";
    }
    if (form.password !== form.confirmPassword) {
      return "Les mots de passe ne correspondent pas.";
    }

    if (accountType === "TENANT") {
      if (!form.dateOfBirth) {
        return "Veuillez indiquer votre date de naissance.";
      }
      const age = ageFromDob(form.dateOfBirth);
      if (age === null) {
        return "Veuillez entrer une date de naissance valide.";
      }
      if (age < 18 || age > 120) {
        return "Le candidat doit avoir entre 18 et 120 ans.";
      }
      if (
        !form.employer.trim() ||
        !form.position.trim() ||
        !form.income ||
        !form.employmentStartDate
      ) {
        return "Veuillez compléter les informations professionnelles.";
      }
      if (Number(form.income) < 0 || Number.isNaN(Number(form.income))) {
        return "Veuillez entrer un revenu valide.";
      }
    }

    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: accountType === "LANDLORD" ? "LANDLORD" : "TENANT",
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          password: form.password,
          avatar: idDocumentUrl || undefined,
          ...(accountType === "TENANT"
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
                      relationship: form.emergencyRelationship.trim() || undefined,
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
            "Une erreur est survenue lors de l'inscription.",
        );
        setIsLoading(false);
        return;
      }

      setSubmitted(true);
    } catch (err) {
      console.error("Sign up error:", err);
      setError("Une erreur est survenue lors de la soumission de votre inscription.");
      setIsLoading(false);
    }
  };

  const companyName = (branding.companyName ?? "").trim() || "PropertyPro";
  const isMissingLogoAsset = (url?: string) =>
    !url || url.startsWith("/images/logo");
  const lightLogo = !isMissingLogoAsset(branding.logoLight)
    ? branding.logoLight
    : branding.logoDark;
  const darkLogo = !isMissingLogoAsset(branding.logoDark)
    ? branding.logoDark
    : branding.logoLight;
  const showLogo = !isMissingLogoAsset(lightLogo) && !logoError;

  // Shared by the form and the submitted-confirmation screen so the two agree
  // about which of them owns the page background. See withSiteChrome above.
  const pageClass = withSiteChrome
    ? "flex flex-1 items-center justify-center py-12 px-4 sm:px-6 lg:px-8"
    : "min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 py-12 px-4 sm:px-6 lg:px-8";

  const Header = (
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
    </div>
  );

  if (submitted) {
    return (
      <div className={pageClass}>
        <div className="max-w-lg w-full space-y-8">
          {Header}
          <Card>
            <CardHeader className="text-center">
              <div className="flex justify-center mb-2">
                <CheckCircle2 className="h-12 w-12 text-green-500" />
              </div>
              <CardTitle>
                Compte créé — En attente de validation
              </CardTitle>
              <CardDescription>
                Merci, {form.firstName.trim() || ""} ! Votre compte {accountType === "LANDLORD" ? "Propriétaire" : "Locataire"} a été créé avec succès et est en attente de vérification.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 p-4 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-200">
                <p className="font-semibold mb-1">Validation requise par l&apos;administrateur</p>
                <p>
                  Pour garantir la sécurité de la plateforme, notre administrateur valide manuellement les nouveaux profils avant d&apos;activer l&apos;accès. Vous pourrez vous connecter dès que votre compte sera approuvé.
                </p>
              </div>
              <Button asChild className="w-full">
                <Link href="/">Retour à l&apos;accueil</Link>
              </Button>
              <div className="text-center">
                <Link href="/auth/signin" className="text-sm text-muted-foreground hover:underline">
                  Page de connexion
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className={pageClass}>
      <div className="max-w-lg w-full space-y-8">
        {Header}
        <div className="text-center">
          <h2 className="text-3xl font-extrabold text-gray-900 dark:text-gray-100">
            {accountType === "LANDLORD"
              ? "Créer un compte Propriétaire"
              : "Postuler comme Locataire"}
          </h2>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {accountType === "LANDLORD"
              ? "Gérez votre parc immobilier, vos baux et vos loyers en toute autonomie."
              : "Remplissez votre dossier locataire pour accéder à votre logement."}
          </p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-2 gap-2 mb-6 p-1 bg-gray-100 dark:bg-gray-800 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setAccountType("LANDLORD");
                  setError("");
                }}
                className={`py-2 text-sm font-medium rounded-md transition-all ${
                  accountType === "LANDLORD"
                    ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm"
                    : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
                }`}
              >
                🏢 Propriétaire
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountType("TENANT");
                  setError("");
                }}
                className={`py-2 text-sm font-medium rounded-md transition-all ${
                  accountType === "TENANT"
                    ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm"
                    : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
                }`}
              >
                🔑 Locataire
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {/* Account details */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                  <UserIcon className="h-4 w-4 text-gray-400" />
                  Coordonnées du compte
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="firstName">Prénom *</Label>
                    <Input
                      id="firstName"
                      value={form.firstName}
                      onChange={update("firstName")}
                      placeholder="Jean"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName">Nom *</Label>
                    <Input
                      id="lastName"
                      value={form.lastName}
                      onChange={update("lastName")}
                      placeholder="Tremblay"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Adresse courriel *</Label>
                  <Input
                    id="email"
                    type="email"
                    value={form.email}
                    onChange={update("email")}
                    placeholder="jean@exemple.com"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Téléphone</Label>
                  <Input
                    id="phone"
                    type="tel"
                    value={form.phone}
                    onChange={update("phone")}
                    placeholder="(514) 123-4567"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="password">Mot de passe *</Label>
                    <Input
                      id="password"
                      type="password"
                      value={form.password}
                      onChange={update("password")}
                      placeholder="Au moins 6 caractères"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirmer le mot de passe *</Label>
                    <Input
                      id="confirmPassword"
                      type="password"
                      value={form.confirmPassword}
                      onChange={update("confirmPassword")}
                      placeholder="Répétez le mot de passe"
                      required
                    />
                  </div>
                </div>
                {accountType === "TENANT" && (
                  <div className="space-y-2">
                    <Label htmlFor="dateOfBirth">Date de naissance *</Label>
                    <Input
                      id="dateOfBirth"
                      type="date"
                      value={form.dateOfBirth}
                      onChange={update("dateOfBirth")}
                      required
                    />
                  </div>
                )}
              </div>

              {accountType === "TENANT" && (
                <>
                  {/* Employment */}
                  <div className="space-y-4 border-t border-gray-200 dark:border-gray-700 pt-6">
                    <div className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                      <Briefcase className="h-4 w-4 text-gray-400" />
                      Emploi et revenus
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="employer">Employeur *</Label>
                        <Input
                          id="employer"
                          value={form.employer}
                          onChange={update("employer")}
                          placeholder="Entreprise Inc."
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="position">Poste occupé *</Label>
                        <Input
                          id="position"
                          value={form.position}
                          onChange={update("position")}
                          placeholder="Gestionnaire"
                          required
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="income">Revenu annuel brut ($) *</Label>
                        <Input
                          id="income"
                          type="number"
                          min="0"
                          value={form.income}
                          onChange={update("income")}
                          placeholder="65000"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="employmentStartDate">Date d&apos;embauche *</Label>
                        <Input
                          id="employmentStartDate"
                          type="date"
                          value={form.employmentStartDate}
                          onChange={update("employmentStartDate")}
                          required
                        />
                      </div>
                    </div>
                  </div>

                  {/* Emergency contact */}
                  <div className="space-y-4 border-t border-gray-200 dark:border-gray-700 pt-6">
                    <div className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                      <Phone className="h-4 w-4 text-gray-400" />
                      Contact d&apos;urgence
                      <span className="font-normal text-gray-400">(optionnel)</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="emergencyName">Nom complet</Label>
                        <Input
                          id="emergencyName"
                          value={form.emergencyName}
                          onChange={update("emergencyName")}
                          placeholder="Marie Tremblay"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="emergencyRelationship">Lien de parenté</Label>
                        <Input
                          id="emergencyRelationship"
                          value={form.emergencyRelationship}
                          onChange={update("emergencyRelationship")}
                          placeholder="Conjoint / Famille"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="emergencyPhone">Téléphone</Label>
                        <Input
                          id="emergencyPhone"
                          type="tel"
                          value={form.emergencyPhone}
                          onChange={update("emergencyPhone")}
                          placeholder="(514) 987-6543"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="emergencyEmail">Courriel</Label>
                        <Input
                          id="emergencyEmail"
                          type="email"
                          value={form.emergencyEmail}
                          onChange={update("emergencyEmail")}
                          placeholder="marie@exemple.com"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}
              {/* Document de vérification d'identité */}
              <div className="space-y-3 border-t border-gray-200 dark:border-gray-700 pt-6">
                <Label htmlFor="idDocument" className="text-sm font-semibold flex items-center justify-between">
                  <span>Pièce d&apos;identité / Document de vérification</span>
                  <span className="text-xs font-normal text-muted-foreground">(Recommandé pour validation rapide)</span>
                </Label>
                <div className="flex items-center gap-3">
                  <Input
                    id="idDocument"
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileUpload}
                    disabled={isUploadingDoc}
                    className="cursor-pointer file:cursor-pointer"
                  />
                  {isUploadingDoc && <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />}
                </div>
                {idDocumentUrl ? (
                  <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Document téléversé avec succès
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Format image (JPG, PNG) ou PDF. Ce document sera transmis à l&apos;administrateur pour la validation de votre compte.
                  </p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={isLoading || isUploadingDoc}>
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Création en cours...
                  </>
                ) : accountType === "LANDLORD" ? (
                  "Créer mon compte Propriétaire"
                ) : (
                  "Soumettre ma candidature"
                )}
              </Button>

              <p className="text-center text-sm text-gray-600 dark:text-gray-400">
                Already have an account?{" "}
                <Link
                  href="/auth/signin"
                  className="font-medium text-primary hover:underline"
                >
                  Sign in
                </Link>
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
