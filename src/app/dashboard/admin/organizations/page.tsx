"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { PROPERTY_SECTORS, type PropertySector } from "@/lib/platform/catalog";
import { PLAN_TIERS, countedSectors, type PlanTier } from "@/lib/platform/plans";
import { SECTOR_NAMES } from "@/lib/sectors/profiles";
import { pick } from "@/lib/sectors/types";
import { UI, errorText, sectorApi, t, useLang } from "@/components/sectors/sector-ui";

type OrganizationRow = {
  organizationId: string;
  name: string;
  plan: PlanTier;
  extraSectorSlots: number;
  sectorLimit: number;
  enabledSectors: PropertySector[];
  usableSectors: PropertySector[];
  memberCount: number;
  status: string;
};

const PLAN_NAMES: Record<PlanTier, { fr: string; en: string }> = {
  essential: { fr: "Essentiel", en: "Essential" },
  professional: { fr: "Professionnel", en: "Professional" },
  enterprise: { fr: "Entreprise", en: "Enterprise" },
};

export default function AdminOrganizationsPage() {
  const lang = useLang();
  const [rows, setRows] = useState<OrganizationRow[] | null>(null);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [draft, setDraft] = useState<Record<string, { plan: PlanTier; extra: number }>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await sectorApi<OrganizationRow[]>("GET", `/api/admin/organizations${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ""}`);
    if (!result.ok) {
      setMessage({ kind: "error", text: errorText(result, lang) });
      setRows([]);
      return;
    }
    setRows(result.data ?? []);
  }, [lang, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (row: OrganizationRow) => {
    const next = draft[row.organizationId] ?? { plan: row.plan, extra: row.extraSectorSlots };
    setSaving(row.organizationId);
    const result = await sectorApi("PATCH", `/api/admin/organizations/${row.organizationId}`, { plan: next.plan, extraSectorSlots: next.extra });
    setSaving(null);
    if (!result.ok) return setMessage({ kind: "error", text: errorText(result, lang) });
    setMessage({ kind: "success", text: lang === "fr" ? `Abonnement de « ${row.name} » mis à jour.` : `Plan of "${row.name}" updated.` });
    setDraft((current) => {
      const { [row.organizationId]: _removed, ...rest } = current;
      return rest;
    });
    await load();
  };

  const control = "h-9 rounded-md border border-gray-300 bg-white px-2 text-sm dark:border-gray-700 dark:bg-gray-800";
  const sectorName = (sector: PropertySector) => pick(SECTOR_NAMES[sector], lang);

  return (
    <div className="space-y-5 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-semibold">{lang === "fr" ? "Abonnements des organisations" : "Organization plans"}</h1>
        <p className="text-muted-foreground">
          {lang === "fr"
            ? "La facturation est simulée : c'est ici qu'un administrateur Bendo décide du plan et des places de secteur de chaque organisation. Le plan Essentiel inclut un secteur, plus les places achetées ; Professionnel et Entreprise les incluent tous."
            : "Billing is simulated: this is where a Bendo administrator sets each organization's plan and sector slots. Essential includes one sector plus purchased slots; Professional and Enterprise include all of them."}
        </p>
      </header>

      <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void load(); }}>
        <input className={`${control} w-64`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={lang === "fr" ? "Rechercher une organisation" : "Search organizations"} aria-label={lang === "fr" ? "Rechercher une organisation" : "Search organizations"} />
        <Button type="submit" variant="outline">{lang === "fr" ? "Rechercher" : "Search"}</Button>
      </form>

      {message ? (
        <p role={message.kind === "error" ? "alert" : "status"} className={`rounded-md p-3 text-sm ${message.kind === "error" ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-200" : "bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200"}`}>{message.text}</p>
      ) : null}

      {rows === null ? <p className="text-muted-foreground">{t(UI.loading, lang)}</p> : rows.length === 0 ? (
        <p className="text-muted-foreground">{lang === "fr" ? "Aucune organisation pour le moment. Elles apparaissent quand un propriétaire ouvre un secteur d'affaires." : "No organizations yet. They appear when an owner opens a business sector."}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="p-3">{lang === "fr" ? "Organisation" : "Organization"}</th>
                <th className="p-3">{lang === "fr" ? "Membres" : "Members"}</th>
                <th className="p-3">{lang === "fr" ? "Secteurs ouverts" : "Open sectors"}</th>
                <th className="p-3">{lang === "fr" ? "Plan" : "Plan"}</th>
                <th className="p-3">{lang === "fr" ? "Places en plus" : "Extra slots"}</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const current = draft[row.organizationId] ?? { plan: row.plan, extra: row.extraSectorSlots };
                const changed = current.plan !== row.plan || current.extra !== row.extraSectorSlots;
                const locked = row.enabledSectors.filter((sector) => !row.usableSectors.includes(sector));
                return (
                  <tr key={row.organizationId} className="border-t align-top" data-organization={row.name}>
                    <td className="p-3 font-medium">{row.name}{row.status !== "active" ? <span className="ml-2 text-xs text-amber-700">({row.status})</span> : null}</td>
                    <td className="p-3">{row.memberCount}</td>
                    <td className="p-3">
                      <p>{countedSectors(row.enabledSectors).length} / {row.sectorLimit}</p>
                      <p className="text-xs text-muted-foreground">{row.usableSectors.map(sectorName).join(", ") || "—"}</p>
                      {locked.length > 0 ? <p className="text-xs text-amber-700">{lang === "fr" ? "Fermés par le plan : " : "Closed by the plan: "}{locked.map(sectorName).join(", ")}</p> : null}
                    </td>
                    <td className="p-3">
                      <select className={control} aria-label={`${lang === "fr" ? "Plan de" : "Plan of"} ${row.name}`} value={current.plan} onChange={(event) => setDraft({ ...draft, [row.organizationId]: { ...current, plan: event.target.value as PlanTier } })}>
                        {PLAN_TIERS.map((tier) => <option key={tier} value={tier}>{pick(PLAN_NAMES[tier], lang)}</option>)}
                      </select>
                    </td>
                    <td className="p-3">
                      <select className={control} disabled={current.plan !== "essential"} aria-label={`${lang === "fr" ? "Places en plus pour" : "Extra slots for"} ${row.name}`} value={current.extra} onChange={(event) => setDraft({ ...draft, [row.organizationId]: { ...current, extra: Number(event.target.value) } })}>
                        {Array.from({ length: PROPERTY_SECTORS.length }, (_, index) => <option key={index} value={index}>{index}</option>)}
                      </select>
                    </td>
                    <td className="p-3">
                      <Button size="sm" disabled={!changed || saving === row.organizationId} onClick={() => void save(row)}>{lang === "fr" ? "Enregistrer" : "Save"}</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
