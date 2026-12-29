import type { AccessArea } from "@/lib/platform/access";

/**
 * Zone d'accès et niveau exigés par chaque outil d'un secteur. Une seule table : le serveur s'en sert pour refuser,
 * l'interface pour griser le bouton. « write » = l'outil crée ou modifie des données.
 */
export const ACTION_ACCESS: Record<string, { area: AccessArea; level: "read" | "write" }> = {
  "generate-monthly-charges": { area: "finance", level: "write" },
  "invite-party": { area: "occupancy", level: "write" },
  "cam-reconciliation": { area: "finance", level: "read" },
  valuation: { area: "reporting", level: "read" },
  "allocate-fees": { area: "finance", level: "write" },
  "special-assessment": { area: "finance", level: "write" },
  "reserve-projection": { area: "finance", level: "read" },
  "tally-votes": { area: "operations", level: "write" },
  "suggest-pricing": { area: "finance", level: "write" },
  "run-delinquency": { area: "finance", level: "write" },
  "suggest-roommates": { area: "occupancy", level: "read" },
  "assign-move-slots": { area: "occupancy", level: "read" },
  availability: { area: "occupancy", level: "read" },
  "check-in": { area: "occupancy", level: "write" },
  "check-out": { area: "occupancy", level: "write" },
  "night-audit": { area: "finance", level: "write" },
  "cancel-stay": { area: "occupancy", level: "write" },
};
