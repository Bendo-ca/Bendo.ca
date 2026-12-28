"use client";

/**
 * Cartes « une par secteur » du tableau de bord d'accueil. Le résidentiel d'origine et les autres secteurs
 * s'y côtoient avec les mêmes indicateurs (logements ou espaces, occupation, revenus, en retard, alertes).
 * Les chiffres viennent du serveur, qui applique déjà l'organisation, l'abonnement, le rôle et la portée du propriétaire.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { PropertySector } from "@/lib/platform/catalog";
import type { ResidentialSummary } from "@/lib/sectors/residential-summary";
import { SECTOR_NAMES, getSectorProfile } from "@/lib/sectors/profiles";
import { pick, type Lang } from "@/lib/sectors/types";
import { errorText, money, sectorApi, type Row } from "./sector-ui";

export type Overview = {
  residential: (ResidentialSummary & { truncated?: boolean }) | null;
  sectors: Row[];
  consolidated: Row[];
};

export function useSectorsOverview() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [failed, setFailed] = useState<ApiFailure | null>(null);
  const reload = useCallback(async () => {
    const result = await sectorApi<Overview>("GET", "/api/sectors/overview");
    if (!result.ok) {
      setFailed({ ok: false, status: result.status, error: result.error });
      setOverview({ residential: null, sectors: [], consolidated: [] });
      return;
    }
    setFailed(null);
    setOverview({ residential: result.data?.residential ?? null, sectors: result.data?.sectors ?? [], consolidated: result.data?.consolidated ?? [] });
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { overview, failed, reload };
}
type ApiFailure = { ok: false; status: number; error?: string };

const EXPERIMENTAL: readonly string[] = ["hospitality"];

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: "alert" }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={tone === "alert" ? "font-medium text-red-700 dark:text-red-300" : undefined}>{value}</dd>
    </>
  );
}

export function SectorCards({ overview, lang, compact = false, showResidential = true, onError }: { overview: Overview; lang: Lang; compact?: boolean; showResidential?: boolean; onError?: (message: string) => void }) {
  const router = useRouter();
  const fr = lang === "fr";
  const residential = showResidential ? overview.residential : null;

  const open = async (organizationId: string, sector: string) => {
    const result = await sectorApi("POST", "/api/workspace", { action: "select", organizationId, sector });
    if (!result.ok) return onError?.(errorText(result, lang));
    router.push(`/dashboard/sectors/${sector}`);
  };

  return (
    <section className={`grid gap-4 ${compact ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3"}`} aria-label={fr ? "Vos secteurs" : "Your sectors"}>
      {residential ? (
        <article data-card="residential" className="flex flex-col justify-between gap-3 rounded-lg border p-4">
          <div>
            <h2 className="font-semibold">{fr ? "Résidentiel" : "Residential"}</h2>
            <p className="text-sm text-muted-foreground">{fr ? "Vos propriétés résidentielles" : "Your residential properties"}</p>
            <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
              <Stat label={fr ? "Propriétés" : "Properties"} value={residential.properties} />
              <Stat label={fr ? "Logements occupés" : "Occupied units"} value={`${residential.occupiedUnits} / ${residential.units}`} />
              <Stat label={fr ? "Occupation" : "Occupancy"} value={`${residential.occupancyPct} %`} />
              <Stat label={fr ? "Loyers en place" : "Rent in place"} value={money(residential.inPlaceMonthlyCents, lang)} />
              <Stat label={fr ? "En retard" : "Overdue"} value={money(residential.overdueReceivablesCents, lang)} tone={residential.overdueReceivablesCents > 0 ? "alert" : undefined} />
              <Stat label={fr ? "Alertes" : "Alerts"} value={residential.alerts.length} />
            </dl>
            {residential.truncated ? <p className="mt-2 text-xs text-amber-700">{fr ? "Chiffres partiels : la limite d'affichage est atteinte." : "Partial figures: the display limit was reached."}</p> : null}
          </div>
          <Button asChild><Link href="/dashboard">{fr ? "Ouvrir" : "Open"}</Link></Button>
        </article>
      ) : null}

      {overview.sectors.map((summary) => {
        const profile = getSectorProfile(summary.sector as PropertySector);
        return (
          <article key={`${summary.organizationId}:${summary.sector}`} data-card={summary.sector} className="flex flex-col justify-between gap-3 rounded-lg border p-4">
            <div>
              <h2 className="font-semibold">
                {pick(SECTOR_NAMES[summary.sector as PropertySector], lang)}
                {EXPERIMENTAL.includes(summary.sector) ? <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-normal text-amber-800">{fr ? "Expérimental" : "Experimental"}</span> : null}
              </h2>
              <p className="text-sm text-muted-foreground">{summary.organizationName}</p>
              {summary.occupancy ? (
                <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
                  <Stat label={fr ? "Espaces occupés" : "Occupied spaces"} value={`${summary.occupancy.occupiedSpaces} / ${summary.occupancy.availableSpaces}`} />
                  <Stat label={fr ? "Occupation" : "Occupancy"} value={`${summary.occupancy.physicalOccupancyPct} %`} />
                  <Stat label={fr ? "Revenus en place" : "Revenue in place"} value={money(summary.occupancy.inPlaceMonthlyCents, lang)} />
                  <Stat label={fr ? "En retard" : "Overdue"} value={money(summary.receivables?.overdueCents, lang)} tone={(summary.receivables?.overdueCents ?? 0) > 0 ? "alert" : undefined} />
                  <Stat label={fr ? "Alertes" : "Alerts"} value={summary.alerts?.length ?? 0} />
                </dl>
              ) : summary.denied ? (
                <p className="mt-2 text-sm text-amber-700">{errorText({ ok: false, status: 403, error: summary.denied }, lang)}</p>
              ) : null}
              {!compact && profile ? <p className="mt-2 text-xs text-muted-foreground">{pick(profile.tagline, lang)}</p> : null}
              {summary.truncated ? <p className="mt-2 text-xs text-amber-700">{fr ? "Chiffres partiels : la limite d'affichage est atteinte." : "Partial figures: the display limit was reached."}</p> : null}
            </div>
            <Button onClick={() => void open(summary.organizationId, summary.sector)} disabled={Boolean(summary.denied)}>{fr ? "Ouvrir" : "Open"}</Button>
          </article>
        );
      })}

      {compact ? null : (
        <article data-card="add" className="flex flex-col items-start justify-between gap-3 rounded-lg border border-dashed p-4">
          <div>
            <h2 className="font-semibold">{fr ? "Ajouter une propriété" : "Add a property"}</h2>
            <p className="text-sm text-muted-foreground">{fr ? "Choisissez son type : les outils s'adaptent." : "Pick its type: the tools adapt."}</p>
          </div>
          <Button asChild variant="outline"><Link href="/dashboard/properties/new">{fr ? "Ajouter" : "Add"}</Link></Button>
        </article>
      )}
    </section>
  );
}

export function ConsolidatedPanels({ overview, lang }: { overview: Overview; lang: Lang }) {
  const fr = lang === "fr";
  return (
    <>
      {overview.consolidated.map((total) => (
        <section key={total.organizationId} className="rounded-lg border bg-muted/30 p-4">
          <h2 className="font-semibold">{fr ? "Vue consolidée" : "Consolidated view"} — {total.organizationName}</h2>
          <dl className="mt-2 grid gap-3 sm:grid-cols-4">
            <div><dt className="text-sm text-muted-foreground">{fr ? "Espaces" : "Spaces"}</dt><dd className="text-xl font-semibold">{total.occupiedSpaces} / {total.totalSpaces}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{fr ? "Revenus mensuels en place" : "In-place monthly revenue"}</dt><dd className="text-xl font-semibold">{money(total.inPlaceMonthlyCents, lang)}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{fr ? "À recevoir" : "Receivable"}</dt><dd className="text-xl font-semibold">{money(total.openReceivablesCents, lang)}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{fr ? "En retard" : "Overdue"}</dt><dd className="text-xl font-semibold">{money(total.overdueReceivablesCents, lang)}</dd></div>
          </dl>
        </section>
      ))}
    </>
  );
}
