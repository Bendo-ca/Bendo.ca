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
  ShieldCheck,
  FileText,
  Camera,
  UploadCloud,
  X,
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

  // Advanced KYC states
  const [docType, setDocType] = useState<"driver_license" | "passport" | "national_id" | "residence_permit">("driver_license");
  const [docNumber, setDocNumber] = useState<string>("");
  const [docExpiry, setDocExpiry] = useState<string>("");
  const [issuingCountry, setIssuingCountry] = useState<string>("Canada");
  const [idFrontUrl, setIdFrontUrl] = useState<string>("");
  const [idBackUrl, setIdBackUrl] = useState<string>("");
  const [selfieUrl, setSelfieUrl] = useState<string>("");
  const [proofOfOwnershipUrl, setProofOfOwnershipUrl] = useState<string>("");

  const [uploadingFront, setUploadingFront] = useState<boolean>(false);
  const [uploadingBack, setUploadingBack] = useState<boolean>(false);
  const [uploadingSelfie, setUploadingSelfie] = useState<boolean>(false);
  const [uploadingProof, setUploadingProof] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const branding = { ...DEFAULT_BRANDING, ...initialBranding };

  const update =
    (field: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement>): void =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const uploadKycFile = async (
    file: File,
    role: "id_front" | "id_back" | "selfie" | "proof_of_ownership",
    setLoading: (l: boolean) => void,
    setUrl: (url: string) => void,
  ) => {
    setLoading(true);
    setError("");
    const fd = new FormData();
    fd.append("file", file);
    fd.append("role", role);

    try {
      const res = await fetch("/api/upload/kyc", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.url) {
        throw new Error(data.error || "Échec du téléversement du fichier.");
      }
      setUrl(data.url);
    } catch (err: any) {
      console.error(`Upload error for ${role}:`, err);
      setError(err.message || "Erreur lors du téléversement du document.");
    } finally {
      setLoading(false);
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

    // KYC Verification Validations
    if (!docNumber.trim()) {
      return "Veuillez renseigner le numéro de votre pièce d'identité.";
    }
    if (!docExpiry) {
      return "Veuillez renseigner la date d'expiration de votre pièce d'identité.";
    }
    const expiry = new Date(docExpiry);
    if (isNaN(expiry.getTime()) || expiry <= new Date()) {
      return "Votre pièce d'identité semble expirée. Veuillez renseigner une date d'expiration valide.";
    }
    if (!idFrontUrl) {
      return "Veuillez téléverser la photo recto de votre pièce d'identité.";
    }
    if (docType !== "passport" && !idBackUrl) {
      return "Veuillez téléverser la photo verso de votre pièce d'identité.";
    }
    if (!selfieUrl) {
      return "Veuillez téléverser un selfie de votre visage pour vérification faciale avec votre document.";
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
          avatar: selfieUrl || idFrontUrl || undefined,
          kyc: {
            documentType: docType,
            documentNumber: docNumber.trim(),
            issuingCountry: issuingCountry.trim() || "Canada",
            expiryDate: docExpiry,
            idFrontUrl,
            idBackUrl: docType === "passport" ? null : (idBackUrl || null),
            selfieUrl,
            proofOfOwnershipUrl: proofOfOwnershipUrl || null,
          },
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
                Dossier KYC Transmis — En attente de validation
              </CardTitle>
              <CardDescription>
                Merci, {form.firstName.trim() || ""} ! Votre compte {accountType === "LANDLORD" ? "Propriétaire" : "Locataire"} et vos pièces d&apos;identité KYC ont été soumis avec succès.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg bg-blue-50 dark:bg-blue-950/40 p-4 border border-blue-200 dark:border-blue-800 text-sm text-blue-900 dark:text-blue-200 space-y-2">
                <p className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  Vérification par l&apos;Administrateur
                </p>
                <p className="text-xs leading-relaxed text-blue-800 dark:text-blue-300">
                  Un courriel d&apos;alerte avec vos pièces justificatives et votre selfie a été expédié à l&apos;administrateur (<strong>sifmarchane02@gmail.com</strong>).
                </p>
                <p className="text-xs leading-relaxed text-blue-800 dark:text-blue-300">
                  Dès que votre dossier sera examiné et approuvé, vous recevrez un courriel de confirmation et votre accès sera immédiatement actif.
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
              {/* KYC Verification Module */}
              <div className="space-y-6 border-t border-gray-200 dark:border-gray-700 pt-6">
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/50 dark:bg-blue-950/30">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="h-6 w-6 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-bold text-blue-950 dark:text-blue-200">
                        Vérification d&apos;Identité Obligatoire (KYC)
                      </h4>
                      <p className="text-xs text-blue-800 dark:text-blue-300 mt-1 leading-relaxed">
                        Pour sécuriser la communauté Bendo.ca, un administrateur vérifie vos pièces justificatives et votre selfie avant d&apos;activer votre compte.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Document Type Selector */}
                <div className="space-y-2">
                  <Label htmlFor="docType" className="text-sm font-semibold">
                    Type de pièce d&apos;identité officielle *
                  </Label>
                  <select
                    id="docType"
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as any)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <option value="driver_license">Permis de conduire (Canada / International)</option>
                    <option value="passport">Passeport</option>
                    <option value="national_id">Carte nationale d&apos;identité</option>
                    <option value="residence_permit">Carte de résident permanent</option>
                  </select>
                </div>

                {/* Doc Number & Expiry */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="docNumber" className="text-sm font-semibold">
                      Numéro du document *
                    </Label>
                    <Input
                      id="docNumber"
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                      placeholder="ex: M1234-56789-01"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="docExpiry" className="text-sm font-semibold">
                      Date d&apos;expiration *
                    </Label>
                    <Input
                      id="docExpiry"
                      type="date"
                      value={docExpiry}
                      onChange={(e) => setDocExpiry(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {/* Upload Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Front */}
                  <div className="space-y-2 rounded-xl border border-gray-200 dark:border-gray-700 p-4 bg-gray-50/50 dark:bg-gray-800/50">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>Pièce — Recto *</span>
                      {idFrontUrl && <CheckCircle2 className="h-4 w-4 text-green-500" />}
                    </Label>
                    {idFrontUrl ? (
                      <div className="relative aspect-[3/2] w-full overflow-hidden rounded-lg border border-gray-300 dark:border-gray-600 bg-black/5">
                        <img src={idFrontUrl} alt="Recto pièce" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setIdFrontUrl("")}
                          className="absolute top-2 right-2 rounded-full bg-black/60 p-1 text-white hover:bg-black"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center aspect-[3/2] w-full rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 hover:border-primary cursor-pointer p-4 transition-colors">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) uploadKycFile(f, "id_front", setUploadingFront, setIdFrontUrl);
                          }}
                          disabled={uploadingFront}
                        />
                        {uploadingFront ? (
                          <Loader2 className="h-6 w-6 animate-spin text-primary" />
                        ) : (
                          <>
                            <FileText className="h-7 w-7 text-muted-foreground mb-1.5" />
                            <span className="text-xs font-medium text-center">Téléverser le Recto</span>
                            <span className="text-[10px] text-muted-foreground mt-0.5">Photo ou Scan clair</span>
                          </>
                        )}
                      </label>
                    )}
                  </div>

                  {/* Back (unless passport) */}
                  {docType !== "passport" ? (
                    <div className="space-y-2 rounded-xl border border-gray-200 dark:border-gray-700 p-4 bg-gray-50/50 dark:bg-gray-800/50">
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                        <span>Pièce — Verso *</span>
                        {idBackUrl && <CheckCircle2 className="h-4 w-4 text-green-500" />}
                      </Label>
                      {idBackUrl ? (
                        <div className="relative aspect-[3/2] w-full overflow-hidden rounded-lg border border-gray-300 dark:border-gray-600 bg-black/5">
                          <img src={idBackUrl} alt="Verso pièce" className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setIdBackUrl("")}
                            className="absolute top-2 right-2 rounded-full bg-black/60 p-1 text-white hover:bg-black"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center aspect-[3/2] w-full rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 hover:border-primary cursor-pointer p-4 transition-colors">
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) uploadKycFile(f, "id_back", setUploadingBack, setIdBackUrl);
                            }}
                            disabled={uploadingBack}
                          />
                          {uploadingBack ? (
                            <Loader2 className="h-6 w-6 animate-spin text-primary" />
                          ) : (
                            <>
                              <FileText className="h-7 w-7 text-muted-foreground mb-1.5" />
                              <span className="text-xs font-medium text-center">Téléverser le Verso</span>
                              <span className="text-[10px] text-muted-foreground mt-0.5">Obligatoire pour cette pièce</span>
                            </>
                          )}
                        </label>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 dark:border-gray-700 p-4 bg-gray-50/20 text-center">
                      <p className="text-xs text-muted-foreground">
                        Passeport sélectionné : le verso n&apos;est pas requis.
                      </p>
                    </div>
                  )}
                </div>

                {/* Face Selfie Box */}
                <div className="space-y-2 rounded-xl border-2 border-primary/30 p-4 bg-primary/5 dark:bg-primary/10">
                  <Label className="text-sm font-semibold flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-primary font-bold">
                      <Camera className="h-4 w-4" />
                      Selfie du visage (Vérification faciale biométrique) *
                    </span>
                    {selfieUrl && <CheckCircle2 className="h-4 w-4 text-green-500" />}
                  </Label>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Prenez une photo de votre visage de face, bien éclairée, sans lunettes de soleil ni filtre, afin que l&apos;administrateur puisse confirmer votre identité par rapport à votre document.
                  </p>
                  {selfieUrl ? (
                    <div className="relative max-w-xs mx-auto aspect-square overflow-hidden rounded-xl border border-primary/40 bg-black/5 mt-2">
                      <img src={selfieUrl} alt="Selfie visage" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setSelfieUrl("")}
                        className="absolute top-2 right-2 rounded-full bg-black/60 p-1 text-white hover:bg-black"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center h-32 w-full rounded-lg border-2 border-dashed border-primary/40 hover:border-primary cursor-pointer p-4 transition-colors mt-2 bg-background/60">
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadKycFile(f, "selfie", setUploadingSelfie, setSelfieUrl);
                        }}
                        disabled={uploadingSelfie}
                      />
                      {uploadingSelfie ? (
                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                      ) : (
                        <>
                          <Camera className="h-7 w-7 text-primary mb-1.5" />
                          <span className="text-xs font-semibold text-primary">Prendre un selfie / Téléverser une photo du visage</span>
                          <span className="text-[11px] text-muted-foreground mt-0.5">JPG, PNG (visage bien visible)</span>
                        </>
                      )}
                    </label>
                  )}
                </div>

                {/* Proof of ownership for landlord */}
                {accountType === "LANDLORD" && (
                  <div className="space-y-2 rounded-xl border border-gray-200 dark:border-gray-700 p-4 bg-gray-50/50 dark:bg-gray-800/50">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>Justificatif de propriété (Optionnel mais recommandé)</span>
                      {proofOfOwnershipUrl && <CheckCircle2 className="h-4 w-4 text-green-500" />}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Titre de propriété, compte de taxes municipales ou acte notarié pour accélérer la validation.
                    </p>
                    {proofOfOwnershipUrl ? (
                      <div className="flex items-center justify-between p-2 rounded-md bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 text-xs text-green-700 dark:text-green-300">
                        <span className="truncate">Justificatif téléversé avec succès</span>
                        <button type="button" onClick={() => setProofOfOwnershipUrl("")} className="text-red-500 hover:underline ml-2">Supprimer</button>
                      </div>
                    ) : (
                      <label className="flex items-center justify-center gap-2 h-10 w-full rounded-md border border-dashed border-gray-300 dark:border-gray-600 hover:border-primary cursor-pointer text-xs font-medium transition-colors">
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) uploadKycFile(f, "proof_of_ownership", setUploadingProof, setProofOfOwnershipUrl);
                          }}
                          disabled={uploadingProof}
                        />
                        {uploadingProof ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <UploadCloud className="h-4 w-4" />}
                        <span>Téléverser un justificatif (PDF ou Image)</span>
                      </label>
                    )}
                  </div>
                )}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={isLoading || uploadingFront || uploadingBack || uploadingSelfie || uploadingProof}
              >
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
