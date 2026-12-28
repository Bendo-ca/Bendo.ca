"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PROPERTY_SECTORS, type PropertySector } from "@/lib/platform/catalog";
import { SECTOR_NAMES, getSectorProfile } from "@/lib/sectors/profiles";
import { pick } from "@/lib/sectors/types";
import { UI, errorText, money, sectorApi, t, useLang, type Row } from "@/components/sectors/sector-ui";

type Workspace = { organizationId: string; organizationName: string; sector: PropertySector };

const EXPERIMENTAL: readonly PropertySector[] = ["hospitality"];

export default function SectorsOverviewPage() {
  const lang = useLang();
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<Workspace[] | null>(null);
  const [overview, setOverview] = useState<{ sectors: Row[]; consolidated: Row[] } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [organizationId, setOrganizationId] = useState("");
  const [sector, setSector] = useState<string>("");
  const [name, setName] = useState("");

  const load = useCallback(async () => {
    const [list, summary] = await Promise.all([sectorApi<{ workspaces: Workspace[] }>("GET", "/api/workspace"), sectorApi<{ sectors: Row[]; consolidated: Row[] }>("GET", "/api/sectors/overview")]);
    setWorkspaces(list.data?.workspaces ?? []);
    setOverview(summary.data ?? { sectors: [], consolidated: [] });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const organizations = useMemo(() => [...new Map((workspaces ?? []).map((workspace) => [workspace.organizationId, workspace.organizationName])).entries()], [workspaces]);
  const selectedOrg = organizationId || organizations[0]?.[0] || "";
  const openSectors = new Set((workspaces ?? []).filter((workspace) => workspace.organizationId === selectedOrg).map((workspace) => workspace.sector));
  const addable = PROPERTY_SECTORS.filter((candidate) => !openSectors.has(candidate));

  const open = async (workspace: Workspace) => {
    await sectorApi("POST", "/api/workspace", { action: "select", organizationId: workspace.organizationId, sector: workspace.sector });
    router.push(workspace.sector === "residential" ? "/dashboard" : `/dashboard/sectors/${workspace.sector}`);
  };

  const create = async () => {
    const result = await sectorApi("POST", "/api/workspace", { action: "create", name, sectors: [sector] });
    if (!result.ok) return setMessage(errorText(result, lang));
    setMessage(null);
    setName("");
    await load();
  };

  const add = async () => {
    const result = await sectorApi("POST", "/api/workspace", { action: "add-sector", organizationId: selectedOrg, sector: sector || addable[0] });
    if (!result.ok) return setMessage(errorText(result, lang));
    setMessage(null);
    await load();
  };

  if (workspaces === null) return <p className="p-6 text-muted-foreground">{t(UI.loading, lang)}</p>;

  const control = "h-10 rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800";
  const sectorLabel = (id: string) => `${pick(SECTOR_NAMES[id as PropertySector], lang)}${EXPERIMENTAL.includes(id as PropertySector) ? (lang === "fr" ? " (expérimental)" : " (experimental)") : ""}`;

  return (
    <div className="space-y-8 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-semibold">{lang === "fr" ? "Secteurs d'affaires" : "Business sectors"}</h1>
        <p className="text-muted-foreground">
          {lang === "fr"
            ? "Chaque secteur a ses propres outils et indicateurs. Vos données sont isolées par organisation et chaque accès est vérifié par le serveur."
            : "Each sector has its own tools and metrics. Your data is isolated per organization and every access is checked by the server."}
        </p>
      </header>

      {message ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{message}</p> : null}

      {(overview?.consolidated ?? []).map((total) => (
        <section key={total.organizationId} className="rounded-lg border bg-muted/30 p-4">
          <h2 className="font-semibold">{lang === "fr" ? "Vue consolidée" : "Consolidated view"} — {total.organizationName}</h2>
          <dl className="mt-2 grid gap-3 sm:grid-cols-4">
            <div><dt className="text-sm text-muted-foreground">{lang === "fr" ? "Espaces" : "Spaces"}</dt><dd className="text-xl font-semibold">{total.occupiedSpaces} / {total.totalSpaces}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{lang === "fr" ? "Revenus mensuels en place" : "In-place monthly revenue"}</dt><dd className="text-xl font-semibold">{money(total.inPlaceMonthlyCents, lang)}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{lang === "fr" ? "À recevoir" : "Receivable"}</dt><dd className="text-xl font-semibold">{money(total.openReceivablesCents, lang)}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{lang === "fr" ? "En retard" : "Overdue"}</dt><dd className="text-xl font-semibold">{money(total.overdueReceivablesCents, lang)}</dd></div>
          </dl>
        </section>
      ))}

      {workspaces.length > 0 ? (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((workspace) => {
            const summary = overview?.sectors.find((entry) => entry.organizationId === workspace.organizationId && entry.sector === workspace.sector);
            return (
              <article key={`${workspace.organizationId}:${workspace.sector}`} className="flex flex-col justify-between gap-3 rounded-lg border p-4">
                <div>
                  <h2 className="font-semibold">{sectorLabel(workspace.sector)}</h2>
                  <p className="text-sm text-muted-foreground">{workspace.organizationName}</p>
                  {summary?.legacy ? (
                    <p className="mt-2 text-sm">{lang === "fr" ? "Utilise les écrans d'origine de Bendo." : "Uses Bendo's original screens."}</p>
                  ) : summary?.occupancy ? (
                    <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
                      <dt className="text-muted-foreground">{lang === "fr" ? "Occupation" : "Occupancy"}</dt><dd>{summary.occupancy.physicalOccupancyPct} %</dd>
                      <dt className="text-muted-foreground">{lang === "fr" ? "Espaces" : "Spaces"}</dt><dd>{summary.occupancy.availableSpaces}</dd>
                      <dt className="text-muted-foreground">{lang === "fr" ? "En retard" : "Overdue"}</dt><dd>{money(summary.receivables?.overdueCents, lang)}</dd>
                      <dt className="text-muted-foreground">{lang === "fr" ? "Alertes" : "Alerts"}</dt><dd>{summary.alerts?.length ?? 0}</dd>
                    </dl>
                  ) : summary?.denied ? (
                    <p className="mt-2 text-sm text-amber-700">{errorText({ ok: false, status: 403, error: summary.denied }, lang)}</p>
                  ) : null}
                  {!summary?.legacy && getSectorProfile(workspace.sector) ? <p className="mt-2 text-xs text-muted-foreground">{pick(getSectorProfile(workspace.sector)!.tagline, lang)}</p> : null}
                </div>
                <Button onClick={() => void open(workspace)}>{lang === "fr" ? "Ouvrir" : "Open"}</Button>
              </article>
            );
          })}
        </section>
      ) : null}

      {workspaces.length === 0 ? (
        <section className="max-w-xl space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold">{lang === "fr" ? "Créer votre espace de travail" : "Create your workspace"}</h2>
          <p className="text-sm text-muted-foreground">{lang === "fr" ? "Choisissez le secteur que vous gérez. L'abonnement de base inclut un secteur." : "Pick the sector you manage. The base plan includes one sector."}</p>
          <div className="flex flex-wrap gap-2">
            <input className={`${control} w-64`} placeholder={lang === "fr" ? "Nom de votre organisation" : "Organization name"} value={name} onChange={(event) => setName(event.target.value)} />
            <select className={control} value={sector} onChange={(event) => setSector(event.target.value)}>
              <option value="">{t(UI.choose, lang)}</option>
              {PROPERTY_SECTORS.map((candidate) => <option key={candidate} value={candidate}>{sectorLabel(candidate)}</option>)}
            </select>
            <Button disabled={name.trim().length < 2 || !sector} onClick={() => void create()}>{lang === "fr" ? "Créer" : "Create"}</Button>
          </div>
        </section>
      ) : addable.length > 0 ? (
        <section className="max-w-xl space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold">{lang === "fr" ? "Ouvrir un autre secteur" : "Open another sector"}</h2>
          <div className="flex flex-wrap gap-2">
            {organizations.length > 1 ? (
              <select className={control} value={selectedOrg} onChange={(event) => setOrganizationId(event.target.value)}>
                {organizations.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            ) : null}
            <select className={control} value={sector || addable[0]} onChange={(event) => setSector(event.target.value)}>
              {addable.map((candidate) => <option key={candidate} value={candidate}>{sectorLabel(candidate)}</option>)}
            </select>
            <Button variant="outline" onClick={() => void add()}>{lang === "fr" ? "Ouvrir ce secteur" : "Open this sector"}</Button>
          </div>
          <p className="text-xs text-muted-foreground">{lang === "fr" ? "Selon votre abonnement, un administrateur Bendo peut avoir à ajouter une place de secteur." : "Depending on your plan, a Bendo administrator may need to add a sector slot."}</p>
        </section>
      ) : null}

      <p className="text-xs text-muted-foreground">
        <Link href="/dashboard" className="underline">{lang === "fr" ? "Retour au tableau de bord" : "Back to the dashboard"}</Link>
      </p>
    </div>
  );
}
