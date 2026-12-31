/**
 * Point d'entrée unique « Ajouter une propriété » : à partir du type choisi (l'un des 8 secteurs) et des organisations
 * de la personne, décide où l'envoyer. Fonction pure ; le serveur revérifie chaque action (rôle, abonnement, secteur).
 */
import { roleAllows } from "./access";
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

export type EntryOptions = {
  /**
   * Vrai quand le moteur résidentiel est allumé sur le serveur (`RESIDENTIAL_ENGINE_ENABLED`, voir `residential-engine.ts`).
   * Éteint (par défaut) : le résidentiel passe toujours par le formulaire d'origine, comme avant.
   */
  residentialEngine?: boolean;
};

export function decidePropertyEntry(sector: PropertySector, organizations: readonly EntryOrganization[], options: EntryOptions = {}): EntryDecision {
  if (sector === ORIGINAL_RESIDENTIAL) {
    // Moteur allumé : une nouvelle propriété résidentielle se crée dans le secteur « Résidentiel » de l'organisation de la
    // personne (le résidentiel y est inclus d'office et ne prend aucune place de secteur). Sans organisation où elle peut
    // ajouter des propriétés, on retombe sur le formulaire d'origine : la porte d'entrée ne bloque jamais le résidentiel.
    if (options.residentialEngine) {
      const usable = organizations.filter((organization) => organization.enabledSectors.includes(ORIGINAL_RESIDENTIAL) && organization.memberSectors.includes(ORIGINAL_RESIDENTIAL) && roleAllows(organization.role, "assets", "write"));
      const preferred = usable.find((organization) => roleAllows(organization.role, "admin", "write")) ?? usable[0];
      if (preferred) return { action: "open_sector", organizationId: preferred.organizationId };
    }
    return { action: "open_original_residential" };
  }

  // Le secteur est déjà ouvert et compris dans l'abonnement : on y va directement.
  const open = organizations.find((organization) => {
    const index = countedSectors(organization.enabledSectors).indexOf(sector);
    return index >= 0 && index < organization.sectorLimit && organization.memberSectors.includes(sector);
  });
  if (open) return { action: "open_sector", organizationId: open.organizationId };

  if (organizations.length === 0) return { action: "create_organization" };

  // Ouvrir un secteur est réservé aux administrateurs de l'organisation et limité par l'abonnement.
  const administered = organizations.filter((organization) => roleAllows(organization.role, "admin", "write"));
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
