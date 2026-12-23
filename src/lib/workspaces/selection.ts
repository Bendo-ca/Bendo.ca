import { isPropertySector, type PropertySector } from "./catalog";

export type WorkspaceCandidate = {
  organizationId: string;
  activeSectors: readonly PropertySector[];
  allowedSectors: readonly PropertySector[];
};

/** A sector can be selected only when the organization enables it and the member can access it. */
export function canSelectWorkspace(
  candidate: WorkspaceCandidate | undefined,
  sector: PropertySector,
): boolean {
  return Boolean(
    candidate &&
      candidate.activeSectors.includes(sector) &&
      candidate.allowedSectors.includes(sector),
  );
}

export function parseWorkspaceCookie(value: string | undefined):
  | { organizationId: string; sector: PropertySector }
  | null {
  if (!value) return null;
  const [organizationId, sector, extra] = value.split(":");
  if (!organizationId || !sector || extra !== undefined) return null;
  return isPropertySector(sector) ? { organizationId, sector } : null;
}

export function workspaceCookieValue(organizationId: string, sector: PropertySector): string {
  return `${organizationId}:${sector}`;
}
