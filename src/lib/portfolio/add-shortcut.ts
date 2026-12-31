/**
 * Bendo - Raccourci « Ajouter » des vues de « Mes propriétés »
 *
 * Les vues du portefeuille sont en lecture seule : on ajoute dans la page du secteur. Ce raccourci ouvre cette page sur le bon
 * onglet (et le bon genre de dossier), formulaire d'ajout déjà ouvert (?tab=…&kind=…&new=1).
 * Le secteur est celui du filtre, sinon l'unique secteur qui a des données ; autrement, le choix des secteurs.
 * Le résidentiel garde ses écrans d'origine (le texte de la page vide les nomme) : pas de raccourci pour lui.
 */
import type { PropertySector } from "@/lib/platform/catalog";
import type { PortfolioView } from "./model";

const ADD_TABS: Partial<Record<PortfolioView, string>> = {
  occupants: "tab=parties",
  agreements: "tab=agreements",
  charges: "tab=charges",
  maintenance: "tab=records&kind=work_order",
  inspections: "tab=records&kind=inspection",
  documents: "tab=records&kind=document",
};

export function addShortcut(
  view: PortfolioView,
  sector: PropertySector | null,
  bySector: ReadonlyArray<{ sector: PropertySector }>,
): { sector: PropertySector | null; href: string } | null {
  const tab = ADD_TABS[view];
  if (!tab) return null;
  const target = sector ?? (bySector.length === 1 ? bySector[0].sector : null);
  if (target === "residential") return null;
  return target ? { sector: target, href: `/dashboard/sectors/${target}?${tab}&new=1` } : { sector: null, href: "/dashboard/sectors" };
}
