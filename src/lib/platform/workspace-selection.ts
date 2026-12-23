import { isPropertySector, type PropertySector } from "./catalog";

export type WorkspaceCandidate = {
  organizationId: string;
  enabledSectors: readonly PropertySector[];
  allowedSectors: readonly PropertySector[];
};

export function canSelectWorkspace(
  candidate: WorkspaceCandidate | undefined,
  sector: PropertySector,
): boolean {
  return Boolean(candidate && candidate.enabledSectors.includes(sector) && candidate.allowedSectors.includes(sector));
}

export function serializeWorkspaceSelection(organizationId: string, sector: PropertySector): string {
  return `${organizationId}:${sector}`;
}

export function parseWorkspaceSelection(value: string | undefined): { organizationId: string; sector: PropertySector } | null {
  if (!value) return null;
  const [organizationId, sector, extra] = value.split(":");
  if (!organizationId || !sector || extra !== undefined || !isPropertySector(sector)) return null;
  return { organizationId, sector };
}
