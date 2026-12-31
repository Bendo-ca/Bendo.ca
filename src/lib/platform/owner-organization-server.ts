import "server-only";

import mongoose from "mongoose";
import Organization from "@/models/Organization";
import OrganizationMember from "@/models/OrganizationMember";
import ModuleEntitlement from "@/models/ModuleEntitlement";
import type { AuthenticatedAccessUser } from "@/lib/api-utils";
import { normalizeOrgRole } from "./access";
import { entitlementsForSectors } from "./workspace-plan";
import { residentialEngineEnabled } from "./residential-engine";
import {
  eligibleForOwnerOrganization,
  ownerOrganizationName,
  planOwnerOrganization,
  type OwnerOrganizationCandidate,
} from "./owner-organization";

export type OwnerOrganizationResult = { organizationId: string; created: boolean; residentialAdded: boolean };

/** Variante pour les routes : une panne ici ne doit jamais empêcher la page de s'afficher ; elle est journalisée et réessayée à la requête suivante. */
export async function ensureOwnerOrganizationQuietly(user: AuthenticatedAccessUser): Promise<OwnerOrganizationResult | null> {
  try {
    return await ensureOwnerOrganization(user);
  } catch (error) {
    console.error("[owner-organization] provisioning failed", error instanceof Error ? error.message : error);
    return null;
  }
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: number }).code === 11000;
}

/**
 * Garantit qu'un propriétaire a une organisation dotée du secteur résidentiel (inclus d'office, hors limite de plan).
 * Ne fait rien tant que `RESIDENTIAL_ENGINE_ENABLED` est éteint. Idempotent et sans doublon : on peut l'appeler à
 * chaque requête. Ne modifie ni ne supprime aucune donnée existante : il ajoute seulement.
 */
export async function ensureOwnerOrganization(user: AuthenticatedAccessUser): Promise<OwnerOrganizationResult | null> {
  if (!residentialEngineEnabled() || !eligibleForOwnerOrganization(user)) return null;
  return provisionOwnerOrganization({ id: user.id, role: user.role, firstName: user.firstName, lastName: user.lastName, email: user.email });
}

/** Les informations d'une personne qui suffisent à lui préparer son organisation. */
export type OwnerPerson = { id: string; role: string; firstName?: string | null; lastName?: string | null; email?: string | null };

/**
 * Cœur de `ensureOwnerOrganization`, sans le contrôle de l'interrupteur : sert aussi à l'outil de copie des données
 * d'origine, qui doit pouvoir rattacher les propriétés à l'organisation de leur propriétaire. L'appelant décide
 * si la personne a droit à une organisation (`eligibleForOwnerOrganization`).
 */
export async function provisionOwnerOrganization(user: OwnerPerson): Promise<OwnerOrganizationResult> {
  const memberships = await OrganizationMember.find({ userId: user.id, isActive: true }).lean();
  const adminMemberships = memberships.filter((membership) => ["org_owner", "org_admin"].includes(normalizeOrgRole(membership.role)));
  const organizations = adminMemberships.length
    ? await Organization.find({ _id: { $in: adminMemberships.map((membership) => membership.organizationId) }, status: "active" }).lean()
    : [];
  const candidates: OwnerOrganizationCandidate[] = organizations.map((organization) => ({
    organizationId: String(organization._id),
    createdAtMs: organization.createdAt ? new Date(organization.createdAt).getTime() : 0,
    enabledSectors: organization.enabledSectors ?? [],
  }));

  const plan = planOwnerOrganization(user.id, candidates);
  if (plan.action === "none") return { organizationId: plan.organizationId, created: false, residentialAdded: false };

  const entitlements = entitlementsForSectors(["residential"]);
  const moduleIds = entitlements.map((entry) => entry.moduleId);
  const organizationId = new mongoose.Types.ObjectId(plan.organizationId);

  if (plan.action === "create") {
    const document = {
      name: ownerOrganizationName({ firstName: user.firstName, lastName: user.lastName, email: user.email }),
      countryCode: "CA",
      baseCurrency: "CAD",
      plan: "essential",
      extraSectorSlots: 0,
      status: "active",
      enabledSectors: ["residential"],
      enabledModules: moduleIds,
    };
    // Identifiant calculé à partir du compte : si deux requêtes arrivent ensemble, une seule organisation existe.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await Organization.updateOne({ _id: organizationId }, { $setOnInsert: document }, { upsert: true });
        break;
      } catch (error) {
        if (!isDuplicateKey(error) || attempt === 1) throw error;
      }
    }
  } else {
    await Organization.updateOne({ _id: organizationId }, { $addToSet: { enabledSectors: "residential", enabledModules: { $each: moduleIds } } });
  }

  for (const { moduleId, source } of entitlements) {
    // $setOnInsert : un droit déjà réglé (par exemple retiré par l'administrateur Bendo) n'est jamais remis en place.
    await ModuleEntitlement.updateOne({ organizationId, moduleId }, { $setOnInsert: { source, enabled: true } }, { upsert: true });
  }

  if (plan.action === "create") {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await OrganizationMember.updateOne(
          { organizationId, userId: user.id },
          { $setOnInsert: { role: "org_owner", allowedSectors: ["residential"], assignedPropertyIds: [], isActive: true } },
          { upsert: true },
        );
        break;
      } catch (error) {
        if (!isDuplicateKey(error) || attempt === 1) throw error;
      }
    }
  } else {
    await OrganizationMember.updateOne({ organizationId, userId: user.id }, { $addToSet: { allowedSectors: "residential" } });
  }

  return { organizationId: plan.organizationId, created: plan.action === "create", residentialAdded: true };
}
