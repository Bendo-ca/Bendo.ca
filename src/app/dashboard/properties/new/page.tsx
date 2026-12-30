"use client";

/**
 * Point d'entrée unique « Ajouter une propriété » : on choisit d'abord le type (les 8 types du site public),
 * puis on arrive au bon formulaire. Le résidentiel garde ses écrans d'origine ; les autres types ouvrent
 * (si l'abonnement le permet) le secteur correspondant et son formulaire d'ajout.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PROPERTY_SECTORS, type PropertySector } from "@/lib/platform/catalog";
import { countedSectors } from "@/lib/platform/plans";
import { decidePropertyEntry, type EntryDecision } from "@/lib/platform/property-entry";
import type { OrganizationSummary } from "@/lib/platform/workspace-server";
import { SECTOR_NAMES, getSectorProfile } from "@/lib/sectors/profiles";
import { pick, type Label } from "@/lib/sectors/types";
import { UI, errorText, sectorApi, t, useLang } from "@/components/sectors/sector-ui";

/** Image de chaque type : celles du site public. */
const SECTOR_IMAGE: Record<PropertySector, string> = {
  residential: "/landing/sectors/residential.webp",
  commercial: "/landing/sectors/commercial.webp",
  senior_living: "/landing/sectors/senior-living.webp",
  student_housing: "/landing/sectors/student-housing.webp",
  condominiums: "/landing/sectors/condominiums.webp",
  industrial: "/landing/sectors/industrial.webp",
  self_storage: "/landing/sectors/self-storage.webp",
  hospitality: "/landing/sectors/hospitality.webp",
};

const RESIDENTIAL_TAGLINE: Label = {
  fr: "Appartements, maisons, duplex, condos, chambres : baux, loyers, entretien et locataires",
  en: "Apartments, houses, duplexes, condos, rooms: leases, rent, maintenance and tenants",
};

const EXPERIMENTAL: readonly PropertySector[] = ["hospitality"];

type Entry = Pick<OrganizationSummary, "organizationId" | "name" | "role" | "enabledSectors" | "memberSectors" | "sectorLimit">;

export default function NewPropertyTypePage() {
  const lang = useLang();
  const router = useRouter();
  const [organizations, setOrganizations] = useState<Entry[] | null>(null);
  const [residentialEngine, setResidentialEngine] = useState(false);
  const [chosen, setChosen] = useState<PropertySector | null>(null);
  const [decision, setDecision] = useState<EntryDecision | null>(null);
  const [organizationId, setOrganizationId] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await sectorApi<{ organizations: Entry[]; residentialEngine?: boolean }>("GET", "/api/workspace");
    if (!result.ok) setMessage(errorText(result, lang));
    setResidentialEngine(result.data?.residentialEngine === true);
    setOrganizations(result.data?.organizations ?? []);
  }, [lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const sectorName = (sector: PropertySector) => pick(SECTOR_NAMES[sector], lang);
  const goToSector = (sector: PropertySector) => router.push(`/dashboard/sectors/${sector}?tab=properties&new=1`);

  const choose = async (sector: PropertySector) => {
    if (!organizations) return;
    setMessage(null);
    setChosen(sector);
    const next = decidePropertyEntry(sector, organizations, { residentialEngine });
    setDecision(next);
    if (next.action === "open_original_residential") return router.push("/dashboard/properties/new/residential");
    // (moteur résidentiel allumé : « open_sector » ci-dessous mène au secteur Résidentiel de l'organisation)
    if (next.action === "add_sector") setOrganizationId(next.organizationId);
    if (next.action === "open_sector") {
      setBusy(true);
      const result = await sectorApi("POST", "/api/workspace", { action: "select", organizationId: next.organizationId, sector });
      setBusy(false);
      if (!result.ok) return setMessage(errorText(result, lang));
      goToSector(sector);
    }
  };

  const createOrganization = async () => {
    if (!chosen) return;
    setBusy(true);
    const result = await sectorApi("POST", "/api/workspace", { action: "create", name: name.trim(), sectors: [chosen] });
    setBusy(false);
    if (!result.ok) return setMessage(errorText(result, lang));
    goToSector(chosen);
  };

  const addSector = async () => {
    if (!chosen) return;
    setBusy(true);
    const result = await sectorApi("POST", "/api/workspace", { action: "add-sector", organizationId, sector: chosen });
    setBusy(false);
    if (!result.ok) {
      setMessage(errorText(result, lang));
      void load();
      return;
    }
    goToSector(chosen);
  };

  const cancel = () => {
    setChosen(null);
    setDecision(null);
    setMessage(null);
  };

  if (organizations === null) return <p className="p-6 text-muted-foreground">{t(UI.loading, lang)}</p>;

  const control = "h-10 rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800";
  const target = decision?.action === "add_sector" ? organizations.find((organization) => organization.organizationId === organizationId) : undefined;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{lang === "fr" ? "Ajouter une propriété" : "Add a property"}</h1>
          <p className="text-sm text-muted-foreground">
            {lang === "fr"
              ? "Choisissez le type de propriété. Les outils, les champs et les indicateurs s'adaptent à votre choix."
              : "Pick the property type. The tools, fields and metrics adapt to your choice."}
          </p>
        </div>
        <Link href="/dashboard/properties"><Button variant="ghost" size="sm">{lang === "fr" ? "Retour aux propriétés" : "Back to properties"}</Button></Link>
      </header>

      {message ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{message}</p> : null}

      {residentialEngine ? (
        <p className="text-sm text-muted-foreground" data-original-residential-link>
          {lang === "fr"
            ? "Les nouvelles propriétés résidentielles se créent maintenant dans votre secteur « Résidentiel ». "
            : "New residential properties are now created in your \"Residential\" sector. "}
          <Link className="underline" href="/dashboard/properties/new/residential">
            {lang === "fr" ? "Utiliser l'ancien formulaire résidentiel" : "Use the original residential form"}
          </Link>
        </p>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label={lang === "fr" ? "Types de propriété" : "Property types"}>
        {PROPERTY_SECTORS.map((sector) => {
          const profile = getSectorProfile(sector);
          const tagline = profile ? pick(profile.tagline, lang) : pick(RESIDENTIAL_TAGLINE, lang);
          const isOpen = organizations.some((organization) => organization.memberSectors.includes(sector));
          return (
            <button
              key={sector}
              type="button"
              disabled={busy}
              onClick={() => void choose(sector)}
              data-sector={sector}
              aria-pressed={chosen === sector}
              className={`flex flex-col overflow-hidden rounded-lg border text-left transition hover:border-blue-500 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60 ${chosen === sector ? "border-blue-600 ring-2 ring-blue-200 dark:ring-blue-900" : ""}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={SECTOR_IMAGE[sector]} alt="" className="h-32 w-full object-cover" loading="lazy" />
              <span className="flex flex-1 flex-col gap-1 p-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{sectorName(sector)}</span>
                  {EXPERIMENTAL.includes(sector) ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">{lang === "fr" ? "Expérimental" : "Experimental"}</span> : null}
                  {sector !== "residential" && isOpen ? <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-800">{lang === "fr" ? "Déjà ouvert" : "Already open"}</span> : null}
                </span>
                <span className="text-sm text-muted-foreground">{tagline}</span>
              </span>
            </button>
          );
        })}
      </section>

      {chosen && decision?.action === "create_organization" ? (
        <section className="max-w-xl space-y-3 rounded-lg border p-4" aria-live="polite">
          <h2 className="font-semibold">{lang === "fr" ? `Ouvrir le secteur « ${sectorName(chosen)} »` : `Open the "${sectorName(chosen)}" sector`}</h2>
          <p className="text-sm text-muted-foreground">
            {lang === "fr"
              ? "Pour ce type de propriété, Bendo crée l'espace de travail de votre organisation. L'abonnement de base inclut un secteur."
              : "For this property type, Bendo creates your organization's workspace. The base plan includes one sector."}
          </p>
          <div className="flex flex-wrap gap-2">
            <input className={`${control} w-72`} value={name} onChange={(event) => setName(event.target.value)} placeholder={lang === "fr" ? "Nom de votre organisation" : "Organization name"} aria-label={lang === "fr" ? "Nom de votre organisation" : "Organization name"} />
            <Button disabled={busy || name.trim().length < 2} onClick={() => void createOrganization()}>{lang === "fr" ? "Créer et continuer" : "Create and continue"}</Button>
            <Button variant="ghost" onClick={cancel}>{lang === "fr" ? "Annuler" : "Cancel"}</Button>
          </div>
        </section>
      ) : null}

      {chosen && decision?.action === "add_sector" ? (
        <section className="max-w-xl space-y-3 rounded-lg border p-4" aria-live="polite">
          <h2 className="font-semibold">{lang === "fr" ? `Ouvrir le secteur « ${sectorName(chosen)} »` : `Open the "${sectorName(chosen)}" sector`}</h2>
          {decision.candidates.length > 1 ? (
            <select className={control} value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} aria-label={lang === "fr" ? "Organisation" : "Organization"}>
              {decision.candidates.map((candidate) => <option key={candidate.organizationId} value={candidate.organizationId}>{candidate.name}</option>)}
            </select>
          ) : null}
          <p className="text-sm text-muted-foreground">
            {lang === "fr"
              ? `Cela utilise une place de secteur de l'abonnement de « ${target?.name ?? ""} » (${countedSectors(target?.enabledSectors ?? []).length} sur ${target?.sectorLimit ?? 0} utilisées). Vos autres secteurs et votre résidentiel d'origine ne changent pas.`
              : `This uses one sector slot of the plan of "${target?.name ?? ""}" (${countedSectors(target?.enabledSectors ?? []).length} of ${target?.sectorLimit ?? 0} used). Your other sectors and your original residential screens do not change.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void addSector()}>{lang === "fr" ? "Ouvrir le secteur et continuer" : "Open the sector and continue"}</Button>
            <Button variant="ghost" onClick={cancel}>{lang === "fr" ? "Annuler" : "Cancel"}</Button>
          </div>
        </section>
      ) : null}

      {chosen && decision?.action === "blocked" ? (
        <section className="max-w-xl space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100" role="status">
          <h2 className="font-semibold">{lang === "fr" ? `Le secteur « ${sectorName(chosen)} » n'est pas disponible pour le moment` : `The "${sectorName(chosen)}" sector is not available right now`}</h2>
          <p className="text-sm">
            {decision.reason === "plan_limit"
              ? lang === "fr"
                ? "Votre abonnement actuel ne comprend pas de place pour un secteur de plus. Demandez à un administrateur Bendo d'ajouter une place ou de passer au plan Professionnel, qui inclut tous les secteurs."
                : "Your current plan has no room for another sector. Ask a Bendo administrator to add a slot or move to the Professional plan, which includes every sector."
              : lang === "fr"
                ? "Seul un administrateur de votre organisation peut ouvrir un nouveau secteur. Demandez-lui de le faire, ou de vous donner accès à ce secteur."
                : "Only an administrator of your organization can open a new sector. Ask them to do it, or to give you access to this sector."}
          </p>
          <Button variant="outline" onClick={cancel}>{lang === "fr" ? "Choisir un autre type" : "Pick another type"}</Button>
        </section>
      ) : null}
    </div>
  );
}
