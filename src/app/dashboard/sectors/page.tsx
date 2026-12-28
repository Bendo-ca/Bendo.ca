"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConsolidatedPanels, SectorCards, useSectorsOverview } from "@/components/sectors/SectorCards";
import { UI, errorText, t, useLang } from "@/components/sectors/sector-ui";

/**
 * Tableau de bord d'accueil des secteurs : une carte par type de propriété exploité (résidentiel d'origine compris).
 * Ouvrir un nouveau secteur se fait par « Ajouter une propriété », qui crée l'espace de travail au besoin.
 */
export default function SectorsOverviewPage() {
  const lang = useLang();
  const fr = lang === "fr";
  const { overview, failed } = useSectorsOverview();
  const [message, setMessage] = useState<string | null>(null);

  if (overview === null) return <p className="p-6 text-muted-foreground">{t(UI.loading, lang)}</p>;

  const empty = !overview.residential && overview.sectors.length === 0;

  return (
    <div className="space-y-8 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{fr ? "Secteurs d'affaires" : "Business sectors"}</h1>
          <p className="text-muted-foreground">
            {fr
              ? "Chaque type de propriété a ses propres outils et indicateurs. Vos données sont isolées et chaque accès est vérifié par le serveur."
              : "Each property type has its own tools and metrics. Your data is isolated and every access is checked by the server."}
          </p>
        </div>
        <Button asChild><Link href="/dashboard/properties/new">{fr ? "Ajouter une propriété" : "Add a property"}</Link></Button>
      </header>

      {message || failed ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{message ?? (failed ? errorText({ ok: false, status: failed.status, error: failed.error }, lang) : "")}</p> : null}

      <ConsolidatedPanels overview={overview} lang={lang} />

      {empty ? (
        <section className="max-w-xl space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold">{fr ? "Aucune propriété pour le moment" : "No properties yet"}</h2>
          <p className="text-sm text-muted-foreground">
            {fr
              ? "Ajoutez votre première propriété en choisissant son type (résidentiel, commercial, industriel, copropriété, résidence pour aînés, logement étudiant, entreposage libre-service ou hôtellerie). Bendo ouvre les bons outils pour ce type."
              : "Add your first property by choosing its type (residential, commercial, industrial, condominium, senior living, student housing, self-storage or hospitality). Bendo opens the right tools for that type."}
          </p>
          <Button asChild><Link href="/dashboard/properties/new">{fr ? "Ajouter ma première propriété" : "Add my first property"}</Link></Button>
        </section>
      ) : (
        <SectorCards overview={overview} lang={lang} onError={setMessage} />
      )}

      <p className="text-xs text-muted-foreground">
        <Link href="/dashboard" className="underline">{fr ? "Retour au tableau de bord" : "Back to the dashboard"}</Link>
      </p>
    </div>
  );
}
