import "server-only";

import type { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createErrorResponse, withAccessAndDB, type AuthenticatedAccessUser } from "@/lib/api-utils";
import Organization from "@/models/Organization";
import OrganizationMember from "@/models/OrganizationMember";
import ModuleEntitlement from "@/models/ModuleEntitlement";
import { isPropertySector, type ModuleId, type PropertySector } from "./catalog";
import {
  AREA_CORE_MODULE,
  SECTOR_MODULE,
  decideSectorAccess,
  propertyScopeFor,
  type AccessArea,
  type AccessDenialReason,
  type OrgRole,
} from "./access";
import { activeEntitlementFor, type EntitlementRecord } from "./entitlements";
import { isPlanTier, type PlanTier } from "./plans";
import { ensureOwnerOrganizationQuietly } from "./owner-organization-server";
import { ACTIVE_WORKSPACE_COOKIE } from "./workspace-server";
import { parseWorkspaceSelection } from "./workspace-selection";

export type SectorContext = {
  user: AuthenticatedAccessUser;
  organizationId: string;
  organizationName: string;
  baseCurrency: string;
  plan: PlanTier;
  sector: PropertySector;
  role: OrgRole;
  /** null = toutes les propriétés de l'organisation ; sinon la liste autorisée. */
  propertyScope: readonly string[] | null;
};

const DENIAL_MESSAGE: Record<AccessDenialReason, string> = {
  not_member: "No workspace gives you access to this sector",
  member_inactive: "Your membership in this organization is inactive",
  organization_inactive: "This organization is suspended",
  sector_not_enabled: "This sector is not enabled for your organization",
  sector_not_allowed: "You are not authorized for this sector",
  sector_not_in_plan: "This sector is not included in your subscription",
  module_unknown: "This module does not exist for this sector",
  module_not_enabled: "This module is not enabled for your organization",
  module_not_entitled: "Your subscription does not include this module",
  module_experimental: "This module is still experimental",
  country_unsupported: "This country is not supported yet",
  role_forbidden: "Your role does not allow this action",
};

export function denialResponse(reason: AccessDenialReason) {
  return createErrorResponse(reason, 403, DENIAL_MESSAGE[reason]);
}

/**
 * Décide l'accès d'une personne à une zone d'un secteur. Toujours appelé côté serveur, à chaque requête.
 * Retourne le contexte (organisation, rôle, immeubles permis) ou la raison du refus.
 */
export async function resolveSectorAccess(
  user: AuthenticatedAccessUser,
  sector: PropertySector,
  area: AccessArea,
  level: "read" | "write",
): Promise<{ ok: true; context: SectorContext } | { ok: false; reason: AccessDenialReason }> {
  // Le résidentiel est inclus d'office : un propriétaire qui l'ouvre directement a déjà son organisation (inactif si le moteur est éteint).
  if (sector === "residential") await ensureOwnerOrganizationQuietly(user);
  const memberships = await OrganizationMember.find({ userId: user.id }).lean();
  const organizations = memberships.length
    ? await Organization.find({ _id: { $in: memberships.map((membership) => membership.organizationId) } }).lean()
    : [];

  const candidates = memberships.flatMap((member) => {
    const organization = organizations.find((candidate) => String(candidate._id) === String(member.organizationId));
    return organization && (organization.enabledSectors as PropertySector[]).includes(sector) ? [{ member, organization }] : [];
  });

  const selection = parseWorkspaceSelection((await cookies()).get(ACTIVE_WORKSPACE_COOKIE)?.value);
  const selected = candidates.find((candidate) => String(candidate.organization._id) === selection?.organizationId);
  // A stale workspace must never silently redirect writes to another organization.
  const chosen = selected ?? (selection?.sector === sector || candidates.length > 1 ? undefined : candidates[0]);
  if (!chosen) return { ok: false, reason: "not_member" };
  if (["maintenance_technician", "owner_investor"].includes(chosen.member.role) && !chosen.member.assignedPropertyIds?.length) return { ok: false, reason: "role_forbidden" };

  const modules: ModuleId[] = [SECTOR_MODULE[sector], AREA_CORE_MODULE[area]];
  const records = (await ModuleEntitlement.find({ organizationId: chosen.organization._id, moduleId: { $in: modules }, enabled: true })
    .select("moduleId source enabled expiresAt")
    .lean()) as unknown as EntitlementRecord[];
  const now = new Date();
  const entitledModules = modules.filter((moduleId) => activeEntitlementFor(records, moduleId, now));
  const experimentalAccess = records.some((record) => record.source === "experimental");

  const plan: PlanTier = isPlanTier(chosen.organization.plan) ? chosen.organization.plan : "essential";
  const decision = decideSectorAccess({
    sector,
    area,
    level,
    organization: {
      status: chosen.organization.status,
      countryCode: chosen.organization.countryCode,
      enabledSectors: chosen.organization.enabledSectors as PropertySector[],
      enabledModules: chosen.organization.enabledModules as ModuleId[],
      plan,
      extraSectorSlots: chosen.organization.extraSectorSlots ?? 0,
    },
    member: {
      isActive: chosen.member.isActive,
      role: chosen.member.role,
      allowedSectors: chosen.member.allowedSectors as PropertySector[],
    },
    entitledModules,
    experimentalAccess,
  });
  if (!decision.allowed) return { ok: false, reason: decision.reason };

  return {
    ok: true,
    context: {
      user,
      organizationId: String(chosen.organization._id),
      organizationName: chosen.organization.name,
      baseCurrency: chosen.organization.baseCurrency,
      plan,
      sector,
      role: decision.role,
      propertyScope: propertyScopeFor(chosen.member.assignedPropertyIds),
    },
  };
}

type RouteContext = { params?: Promise<Record<string, string | string[]>> };

/**
 * Enveloppe des routes /api/sectors/[sector]/... : session valide, base de données, puis accès au secteur.
 * Le secteur vient du chemin ; l'organisation vient de l'appartenance de la personne, jamais de la requête.
 */
export function withSectorAccess(area: AccessArea, level: "read" | "write") {
  return function (
    handler: (context: SectorContext, request: NextRequest, routeContext: RouteContext) => Promise<NextResponse>,
  ) {
    return withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest, routeContext: RouteContext) => {
      const raw = (await routeContext?.params)?.sector;
      const sector = Array.isArray(raw) ? raw[0] : raw;
      if (!isPropertySector(sector)) return createErrorResponse("Unknown property sector", 404);
      const result = await resolveSectorAccess(user, sector, area, level);
      if (!result.ok) return denialResponse(result.reason);
      return handler(result.context, request, routeContext);
    });
  };
}
