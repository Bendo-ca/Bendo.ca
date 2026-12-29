/**
 * Organisation automatique d'un propriétaire : le « dossier entreprise » qui regroupera toutes ses propriétés,
 * quel que soit le secteur. Ce fichier ne contient que les décisions (fonctions pures, testées) ; l'écriture en
 * base est dans `owner-organization-server.ts`.
 *
 * Règles :
 *  - seuls les propriétaires (rôle « gestionnaire ») en reçoivent une, jamais l'administrateur Bendo ni les locataires ;
 *  - un propriétaire qui administre déjà une organisation la garde : on y ajoute le résidentiel au lieu d'en créer une autre ;
 *  - sinon une organisation est créée, avec un identifiant calculé à partir du compte : deux requêtes simultanées
 *    aboutissent à la même organisation, jamais à deux.
 */
import { createHash } from "node:crypto";

export const AUTO_ORGANIZATION_PREFIX = "bendo-owner-organization:";

/** Identifiant (24 caractères hexadécimaux) de l'organisation automatique d'un compte. Stable : toujours le même pour un compte. */
export function autoOrganizationIdFor(userId: string): string {
  return createHash("sha256").update(`${AUTO_ORGANIZATION_PREFIX}${userId}`).digest("hex").slice(0, 24);
}

export type OwnerLike = { isAdmin?: boolean; isManager?: boolean; isActive?: boolean };

/** Vrai pour un propriétaire actif (rôle gestionnaire) qui n'est pas administrateur Bendo. */
export function eligibleForOwnerOrganization(user: OwnerLike): boolean {
  return Boolean(user.isManager) && !user.isAdmin && user.isActive !== false;
}

export type OwnerOrganizationCandidate = {
  organizationId: string;
  createdAtMs: number;
  enabledSectors: readonly string[];
};

export type OwnerOrganizationPlan =
  | { action: "none"; organizationId: string }
  | { action: "add_residential"; organizationId: string }
  | { action: "create"; organizationId: string };

/**
 * Décide quoi faire pour un propriétaire. `candidates` = ses organisations actives où il est administrateur.
 * Fonction pure.
 */
export function planOwnerOrganization(userId: string, candidates: readonly OwnerOrganizationCandidate[]): OwnerOrganizationPlan {
  const autoId = autoOrganizationIdFor(userId);
  const withResidential = candidates.find((candidate) => candidate.enabledSectors.includes("residential"));
  if (withResidential) return { action: "none", organizationId: withResidential.organizationId };
  if (candidates.length === 0) return { action: "create", organizationId: autoId };
  const chosen = candidates.find((candidate) => candidate.organizationId === autoId)
    ?? [...candidates].sort((a, b) => a.createdAtMs - b.createdAtMs || a.organizationId.localeCompare(b.organizationId))[0];
  return { action: "add_residential", organizationId: chosen.organizationId };
}

/** Nom de l'organisation automatique : « Portefeuille de Marie Tremblay » (ou du début du courriel à défaut de nom). */
export function ownerOrganizationName(person: { firstName?: string | null; lastName?: string | null; email?: string | null }): string {
  const full = [person.firstName, person.lastName].map((part) => (part ?? "").trim()).filter(Boolean).join(" ");
  const fallback = (person.email ?? "").split("@")[0]?.trim() ?? "";
  const label = (full || fallback).replace(/\s+/g, " ").slice(0, 120);
  return label.length >= 2 ? `Portefeuille de ${label}` : "Mon portefeuille";
}
