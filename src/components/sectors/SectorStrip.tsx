"use client";

/**
 * Bandeau du tableau de bord d'origine : les secteurs d'affaires de la personne, sous le résidentiel qu'elle voit déjà.
 * N'affiche rien quand elle n'en a aucun (cas courant), pour ne pas encombrer l'écran.
 */
import Link from "next/link";
import { useState } from "react";
import { SectorCards, useSectorsOverview } from "./SectorCards";
import { useLang } from "./sector-ui";

export function SectorStrip() {
  const lang = useLang();
  const { overview } = useSectorsOverview();
  const [error, setError] = useState<string | null>(null);
  if (!overview || overview.sectors.length === 0) return null;
  return (
    <section className="space-y-3" aria-label={lang === "fr" ? "Vos autres secteurs" : "Your other sectors"}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{lang === "fr" ? "Vos autres secteurs" : "Your other sectors"}</h2>
        <Link href="/dashboard/sectors" className="text-sm underline">{lang === "fr" ? "Voir tous les secteurs" : "See all sectors"}</Link>
      </div>
      {error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
      <SectorCards overview={overview} lang={lang} compact showResidential={false} onError={setError} />
    </section>
  );
}
