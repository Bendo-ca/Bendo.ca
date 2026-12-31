"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { ActionsPanel } from "@/components/sectors/ActionsPanel";
import { EntityManager, type EntityName, type Refs } from "@/components/sectors/EntityManager";
import { SectorOverview } from "@/components/sectors/SectorOverview";
import { TeamPanel } from "@/components/sectors/TeamPanel";
import { UI, errorText, sectorApi, t, useLang, type Row } from "@/components/sectors/sector-ui";
import { isPropertySector } from "@/lib/platform/catalog";
import { roleAllows, type AccessArea, type OrgRole } from "@/lib/platform/access";
import { getSectorProfile } from "@/lib/sectors/profiles";
import { residentialProfile } from "@/lib/sectors/profiles/residential";
import { pick, type Label } from "@/lib/sectors/types";

type TabId = "overview" | EntityName | "tools" | "team";
const TABS: { id: TabId; label: Label; area: AccessArea }[] = [
  { id: "overview", label: UI.tabOverview, area: "reporting" },
  { id: "properties", label: UI.tabProperties, area: "assets" },
  { id: "spaces", label: UI.tabSpaces, area: "assets" },
  { id: "parties", label: UI.tabParties, area: "occupancy" },
  { id: "agreements", label: UI.tabAgreements, area: "occupancy" },
  { id: "charges", label: UI.tabCharges, area: "finance" },
  { id: "records", label: UI.tabRecords, area: "operations" },
  { id: "tools", label: UI.tabTools, area: "reporting" },
  { id: "team", label: UI.tabTeam, area: "admin" },
];

export default function SectorPage() {
  const params = useParams<{ sector: string }>();
  const sector = params.sector;
  const lang = useLang();
  // Le navigateur ne connaît pas l'interrupteur du résidentiel (lu côté serveur) : le serveur refuse l'accès s'il est éteint.
  const profile = isPropertySector(sector) ? getSectorProfile(sector) ?? (sector === "residential" ? residentialProfile : undefined) : undefined;

  const [dashboard, setDashboard] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refs, setRefs] = useState<Refs>({ properties: [], spaces: [], parties: [], agreements: [] });
  const [tab, setTab] = useState<TabId>("overview");
  const [kindId, setKindId] = useState<string | null>(null);
  // Arrivée depuis « Ajouter une propriété » ou « Mes propriétés » : ?tab=<onglet>&kind=<genre de dossier>&new=1 ouvre l'onglet et son formulaire d'ajout.
  const [openCreate, setOpenCreate] = useState(false);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const wanted = query.get("tab");
    if (wanted && TABS.some((entry) => entry.id === wanted)) setTab(wanted as TabId);
    const wantedKind = query.get("kind");
    if (wanted === "records" && wantedKind) setKindId(wantedKind);
    if (query.get("new") === "1") setOpenCreate(true);
    // L'adresse redevient propre : un rechargement de la page ne rouvre pas le formulaire.
    if (query.has("tab") || query.has("new") || query.has("kind")) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const reload = useCallback(async () => {
    if (!profile || !isPropertySector(sector)) return;
    const result = await sectorApi<Row>("GET", `/api/sectors/${sector}/dashboard`);
    if (!result.ok) {
      setError(errorText(result, lang));
      return;
    }
    setError(null);
    setDashboard(result.data ?? null);
    const role = result.data?.role as OrgRole;
    const load = async (entity: keyof Refs, area: AccessArea) => (roleAllows(role, area, "read") ? (await sectorApi<Row[]>("GET", `/api/sectors/${sector}/${entity}?limit=200`)).data ?? [] : []);
    const [properties, spaces, parties, agreements] = await Promise.all([load("properties", "assets"), load("spaces", "assets"), load("parties", "occupancy"), load("agreements", "occupancy")]);
    setRefs({ properties, spaces, parties, agreements });
  }, [lang, profile, sector]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const role = dashboard?.role as OrgRole | undefined;
  const readableKinds = useMemo(() => (profile && role ? profile.records.filter((kind) => roleAllows(role, kind.area ?? "operations", "read")) : []), [profile, role]);
  const kind = readableKinds.find((candidate) => candidate.kind === kindId) ?? readableKinds[0];

  if (!profile) {
    return (
      <div className="space-y-3 p-6">
        <p>{lang === "fr" ? "Ce secteur utilise les écrans d'origine de Bendo." : "This sector uses Bendo's original screens."}</p>
        <Link className="text-blue-600 underline" href="/dashboard">{lang === "fr" ? "Retour au tableau de bord" : "Back to the dashboard"}</Link>
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-3 p-6">
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>
        <Link className="text-blue-600 underline" href="/dashboard/sectors">{lang === "fr" ? "Retour aux secteurs" : "Back to sectors"}</Link>
      </div>
    );
  }
  if (!dashboard || !role) return <p className="p-6 text-muted-foreground">{t(UI.loading, lang)}</p>;

  const visibleTabs = TABS.filter((entry) => (entry.id === "team" ? roleAllows(role, "admin", "write") : roleAllows(role, entry.area, "read")) && (entry.id !== "records" || readableKinds.length > 0));
  const active = visibleTabs.find((entry) => entry.id === tab) ?? visibleTabs[0];

  return (
    <div className="space-y-5 p-4 md:p-6">
      <header>
        <p className="text-sm text-muted-foreground"><Link href="/dashboard/sectors" className="underline">{lang === "fr" ? "Secteurs" : "Sectors"}</Link> / {dashboard.organizationName}</p>
        <h1 className="text-2xl font-semibold">{pick(profile.name, lang)}</h1>
        <p className="text-muted-foreground">{pick(profile.tagline, lang)}</p>
      </header>
      <nav className="flex flex-wrap gap-1 border-b" aria-label={pick(profile.name, lang)}>
        {visibleTabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => {
              setOpenCreate(false);
              setTab(entry.id);
            }}
            aria-current={active?.id === entry.id ? "page" : undefined}
            className={`px-3 py-2 text-sm font-medium ${active?.id === entry.id ? "border-b-2 border-blue-600 text-blue-700 dark:text-blue-300" : "text-muted-foreground hover:text-foreground"}`}
          >
            {pick(entry.id === "properties" ? profile.terms.properties : entry.id === "spaces" ? profile.terms.spaces : entry.id === "agreements" ? profile.terms.agreements : entry.id === "parties" ? profile.terms.parties : entry.label, lang)}
          </button>
        ))}
      </nav>
      {active?.id === "overview" ? <SectorOverview dashboard={dashboard} lang={lang} /> : null}
      {active && ["properties", "spaces", "parties", "agreements", "charges"].includes(active.id) ? (
        <EntityManager key={active.id} sector={sector as never} profile={profile} entity={active.id as EntityName} refs={refs} lang={lang} canWrite={roleAllows(role, active.area, "write")} onChanged={() => void reload()} openCreateOnMount={openCreate} />
      ) : null}
      {active?.id === "records" && kind ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1">
            {readableKinds.map((candidate) => (
              <button
                key={candidate.kind}
                type="button"
                onClick={() => setKindId(candidate.kind)}
                className={`rounded-full border px-3 py-1 text-sm ${candidate.kind === kind.kind ? "border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200" : "text-muted-foreground hover:text-foreground"}`}
              >
                {pick(candidate.label, lang)}
              </button>
            ))}
          </div>
          <EntityManager key={`records-${kind.kind}`} sector={sector as never} profile={profile} entity="records" kind={kind} refs={refs} lang={lang} canWrite={roleAllows(role, kind.area ?? "operations", "write")} onChanged={() => void reload()} openCreateOnMount={openCreate} />
        </div>
      ) : null}
      {active?.id === "tools" ? <ActionsPanel sector={sector as never} profile={profile} lang={lang} role={role} properties={refs.properties} /> : null}
      {active?.id === "team" ? <TeamPanel organizationId={dashboard.organizationId} lang={lang} /> : null}
    </div>
  );
}
