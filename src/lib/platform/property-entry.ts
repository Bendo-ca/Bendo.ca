/**
 * Point d'entrée unique « Ajouter une propriété » : à partir du type choisi (l'un des 8 secteurs) et des organisations
 * de la personne, décide où l'envoyer. Fonction pure ; le serveur revérifie chaque action (rôle, abonnement, secteur).
 */
import type { PropertySector } from "./catalog";
import { countedSectors } from "./plans";
import type { OrganizationSummary } from "./workspace-server";

/** Le résidentiel d'origine ne passe pas par une organisation ni par une place de secteur. */
export const ORIGINAL_RESIDENTIAL: PropertySector = "residential";

type EntryOrganization = Pick<OrganizationSummary, "organizationId" | "name" | "role" | "enabledSectors" | "memberSectors" | "sectorLimit">;

export type EntryDecision =
  | { action: "open_original_residential" }
  | { action: "open_sector"; organizationId: string }
  | { action: "add_sector"; organizationId: string; candidates: Array<{ organizationId: string; name: string }> }
  | { action: "create_organization" }
  | { action: "blocked"; reason: "plan_limit" | "not_organization_admin" };

export function decidePropertyEntry(sector: PropertySector, organizations: readonly EntryOrganization[]): EntryDecision {
  if (sector === ORIGINAL_RESIDENTIAL) return { action: "open_original_residential" };

  // Le secteur est déjà ouvert et compris dans l'abonnement : on y va directement.
  const open = organizations.find((organization) => {
    const index = countedSectors(organization.enabledSectors).indexOf(sector);
    return index >= 0 && index < organization.sectorLimit && organization.memberSectors.includes(sector);
  });
  if (open) return { action: "open_sector", organizationId: open.organizationId };

  if (organizations.length === 0) return { action: "create_organization" };

  // Ouvrir un secteur est réservé aux administrateurs de l'organisation et limité par l'abonnement.
  const administered = organizations.filter((organization) => organization.role === "org_admin");
  if (administered.length === 0) return { action: "blocked", reason: "not_organization_admin" };
  // Un secteur ouvert mais au-delà de la limite (après une rétrogradation) ne se rouvre pas en l'ajoutant de nouveau.
  const candidates = administered.filter((organization) => !organization.enabledSectors.includes(sector) && countedSectors(organization.enabledSectors).length < organization.sectorLimit);
  if (candidates.length === 0) return { action: "blocked", reason: "plan_limit" };
  return {
    action: "add_sector",
    organizationId: candidates[0].organizationId,
    candidates: candidates.map((organization) => ({ organizationId: organization.organizationId, name: organization.name })),
  };
}
