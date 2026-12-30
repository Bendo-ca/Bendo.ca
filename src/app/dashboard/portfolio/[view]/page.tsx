"use client";

import { notFound, useParams } from "next/navigation";
import { PortfolioList } from "@/components/portfolio/PortfolioList";
import { isPortfolioView } from "@/lib/portfolio/model";

/**
 * Pages du portefeuille unifié : /dashboard/portfolio/properties | occupants | agreements | charges.
 * Une seule page par sujet pour tous les secteurs ; les données et l'isolation viennent de /api/portfolio.
 */
export default function PortfolioPage() {
  const params = useParams<{ view: string }>();
  if (!isPortfolioView(params.view)) notFound();
  return <PortfolioList key={params.view} view={params.view} />;
}
