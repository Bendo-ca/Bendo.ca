"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Draft = { organizationName?: string; estimatedProperties?: number; estimatedUnits?: number; nextStep: string };

export default function OnboardingClient() {
  const { language } = useLocalizationContext();
  const fr = language === "fr";
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [properties, setProperties] = useState("0");
  const [units, setUnits] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/onboarding", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error();
      const body = await response.json();
      if (!cancelled) {
        setDraft(body.data);
        setName(body.data.organizationName ?? "");
        setLegalName(body.data.legalName ?? "");
        setBusinessEmail(body.data.businessEmail ?? "");
        setProperties(String(body.data.estimatedProperties ?? 0));
        setUnits(String(body.data.estimatedUnits ?? 0));
      }
    }).catch(() => { if (!cancelled) setError(fr ? "Impossible de charger votre progression." : "Unable to load your progress."); });
    return () => { cancelled = true; };
  }, [fr]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    const step = editing ?? draft.nextStep;
    const payload = step === "organization"
      ? { step: "organization", name, legalName, businessEmail, countryCode: "CA", baseCurrency: "CAD" }
      : step === "industries"
        ? { step: "industries", industries: ["residential"] }
        : { step: "portfolio", properties: Number(properties), units: Number(units) };
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error();
      const body = await response.json();
      setDraft(body.data);
      setEditing(null);
    } catch {
      setError(fr ? "Impossible d’enregistrer. Veuillez réessayer." : "Unable to save. Please try again.");
    } finally { setBusy(false); }
  }

  const step = editing ?? draft?.nextStep;
  const steps = ["organization", "industries", "portfolio", "subscription", "import", "complete"];
  const currentIndex = Math.max(0, steps.indexOf(step ?? "organization"));

  return <main className="mx-auto max-w-lg space-y-6 p-6 sm:py-16">
    <p className="text-sm font-semibold text-primary">Bendo</p>
    <h1 className="text-2xl font-semibold">{fr ? "Configurer votre organisation" : "Set up your organization"}</h1>
    {draft && <p className="text-sm text-muted-foreground">{fr ? `Étape ${currentIndex + 1} sur ${steps.length}` : `Step ${currentIndex + 1} of ${steps.length}`}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!draft && !error && <p>{fr ? "Chargement…" : "Loading…"}</p>}
    {draft && step && ["organization", "industries", "portfolio"].includes(step) && <form onSubmit={submit} className="space-y-5">
      {step === "organization" && <><div className="space-y-2"><Label htmlFor="organization-name">{fr ? "Nom de l’organisation" : "Organization name"}</Label><Input id="organization-name" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={160} /></div><div className="space-y-2"><Label htmlFor="legal-name">{fr ? "Nom légal (facultatif)" : "Legal name (optional)"}</Label><Input id="legal-name" value={legalName} onChange={(event) => setLegalName(event.target.value)} maxLength={255} /><p className="text-sm text-muted-foreground">{fr ? "Pays : Canada · Devise : CAD" : "Country: Canada · Currency: CAD"}</p></div></>}
      {step === "organization" && <div className="space-y-2"><Label htmlFor="business-email">{fr ? "Courriel professionnel" : "Business email"}</Label><Input id="business-email" type="email" required maxLength={254} value={businessEmail} onChange={(event) => setBusinessEmail(event.target.value)} /></div>}
      {step === "industries" && <p>{fr ? "Le secteur résidentiel est actuellement disponible." : "Residential is currently available."}</p>}
      {step === "portfolio" && <><div className="space-y-2"><Label htmlFor="properties">{fr ? "Nombre estimé de propriétés" : "Estimated properties"}</Label><Input id="properties" type="number" min="0" max="1000000" required value={properties} onChange={(event) => setProperties(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="units">{fr ? "Nombre estimé de logements" : "Estimated units"}</Label><Input id="units" type="number" min="0" max="10000000" required value={units} onChange={(event) => setUnits(event.target.value)} /></div></>}
      {currentIndex > 0 && <Button type="button" variant="outline" disabled={busy} onClick={() => setEditing(steps[currentIndex - 1])} className="mr-2">{fr ? "Retour" : "Back"}</Button>}
      <Button type="submit" disabled={busy}>{busy ? (fr ? "Enregistrement…" : "Saving…") : (fr ? "Continuer" : "Continue")}</Button>
    </form>}
    {draft && step && !["organization", "industries", "portfolio"].includes(step) && <div className="space-y-4"><p className="text-muted-foreground">{fr ? "La configuration de l’abonnement n’est pas encore disponible. Votre progression est enregistrée." : "Subscription setup is not yet available. Your progress has been saved."}</p><Button variant="outline" onClick={() => setEditing("portfolio")}>{fr ? "Retour" : "Back"}</Button></div>}
  </main>;
}
