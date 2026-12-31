import { NextRequest } from "next/server";
import { canManagePlatformPlans } from "@/lib/platform/hq-access";
import { createErrorResponse, createSuccessResponse, type AuthenticatedAccessUser, withAccessAndDB } from "@/lib/api-utils";
import Organization from "@/models/Organization";
import OrganizationMember from "@/models/OrganizationMember";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory } from "@/models/AuditLog";
import ModuleEntitlement from "@/models/ModuleEntitlement";
import mongoose from "mongoose";
import { isPropertySector, type PropertySector } from "@/lib/platform/catalog";
import { isPlanTier, type PlanTier } from "@/lib/platform/plans";
import { updatePlatformPlan } from "@/lib/platform/update-plan";
import { checkSectorsToAdd, entitlementsForSectors } from "@/lib/platform/workspace-plan";
import { normalizeOrgRole } from "@/lib/platform/access";
import { canRemoveMember, parseMemberInput } from "@/lib/platform/members";
import { getAuthUserByEmail, getAuthUserById } from "@/lib/auth-sql";
import SectorProperty from "@/models/SectorProperty";
import { getActiveWorkspace, listOrganizationsForUser, listWorkspacesForUser, selectWorkspace } from "@/lib/platform/workspace-server";
import { ensureOwnerOrganizationQuietly } from "@/lib/platform/owner-organization-server";
import { residentialEngineEnabled } from "@/lib/platform/residential-engine";

export const dynamic = "force-dynamic";

function uniqueSectors(value: unknown): PropertySector[] {
  return Array.isArray(value) ? [...new Set(value.filter(isPropertySector))] : [];
}

const PLAN_MESSAGE = "Your subscription does not include this many sectors. Ask a Bendo administrator to change the plan.";

export const GET = withAccessAndDB({})(async (user: AuthenticatedAccessUser) => {
  // Un propriétaire reçoit son organisation (et le résidentiel inclus d'office) à sa première visite ; inactif tant que le moteur résidentiel est éteint.
  await ensureOwnerOrganizationQuietly(user);
  const [workspaces, activeWorkspace, organizations] = await Promise.all([listWorkspacesForUser(user.id), getActiveWorkspace(user.id), listOrganizationsForUser(user.id)]);
  // `residentialEngine` dit à l'écran « Ajouter une propriété » où envoyer le résidentiel (moteur allumé : son secteur ; éteint : formulaire d'origine).
  return createSuccessResponse({ workspaces, activeWorkspace, organizations, setupRequired: workspaces.length === 0, residentialEngine: residentialEngineEnabled() });
});

export const POST = withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") return createErrorResponse("A workspace action is required", 400);

  if (body.action === "select") {
    if (typeof body.organizationId !== "string" || !isPropertySector(body.sector)) return createErrorResponse("Invalid workspace selection", 400);
    const activeWorkspace = await selectWorkspace(user.id, body.organizationId, body.sector);
    return activeWorkspace ? createSuccessResponse({ activeWorkspace }) : createErrorResponse("Workspace access was denied", 403);
  }

  if (body.action === "create") {
    if (!user.isManager && !user.isAdmin) return createErrorResponse("Only organization managers can create a workspace", 403);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const countryCode = typeof body.countryCode === "string" ? body.countryCode.trim().toUpperCase() : "CA";
    const baseCurrency = typeof body.baseCurrency === "string" ? body.baseCurrency.trim().toUpperCase() : "CAD";
    const sectors = uniqueSectors(body.sectors);
    if (name.length < 2 || name.length > 160) return createErrorResponse("Organization name must be between 2 and 160 characters", 400);
    if (!/^[A-Z]{2}$/.test(countryCode) || !/^[A-Z]{3}$/.test(baseCurrency) || sectors.length === 0) return createErrorResponse("Provide a country, currency, and at least one valid property sector", 400);
    if (countryCode !== "CA" || baseCurrency !== "CAD") return createErrorResponse("Only Canada and CAD are currently supported", 400);
    // Un nouvel espace démarre à l'abonnement de base ; seul un administrateur Bendo peut démarrer plus haut.
    const requestedPlan = body.plan === undefined ? "essential" : body.plan;
    if (!isPlanTier(requestedPlan)) return createErrorResponse("Unknown plan", 400);
    if (requestedPlan !== "essential" && !canManagePlatformPlans(user, process.env.BENDO_HQ_OWNER_IDS)) return createErrorResponse("Only a Bendo administrator can choose a plan", 403);
    const plan: PlanTier = requestedPlan;
    const limit = checkSectorsToAdd(plan, [], sectors);
    if (!limit.ok) return createErrorResponse(limit.reason, 403, PLAN_MESSAGE);

    const entitlements = entitlementsForSectors(sectors);
    const modules = entitlements.map((entry) => entry.moduleId);
    const organization = await Organization.create({ name, countryCode, baseCurrency, plan, enabledSectors: sectors, enabledModules: modules });
    try {
      await OrganizationMember.create({ organizationId: organization._id, userId: user.id, role: "org_owner", allowedSectors: sectors });
      await ModuleEntitlement.insertMany(entitlements.map(({ moduleId, source }) => ({ organizationId: organization._id, moduleId, source, enabled: true })));
    } catch (error) {
      // No legacy record is touched: compensate only the organization being created.
      await Promise.allSettled([
        OrganizationMember.deleteMany({ organizationId: organization._id }),
        ModuleEntitlement.deleteMany({ organizationId: organization._id }),
        Organization.deleteOne({ _id: organization._id }),
      ]);
      throw error;
    }
    const activeWorkspace = await selectWorkspace(user.id, String(organization._id), sectors[0]);
    return createSuccessResponse({ organizationId: String(organization._id), activeWorkspace }, "Organization workspace created", 201);
  }

  if (body.action === "add-sector") {
    if (typeof body.organizationId !== "string" || !isPropertySector(body.sector) || !/^[a-f\d]{24}$/i.test(body.organizationId)) return createErrorResponse("Invalid request", 400);
    const organizationId = new mongoose.Types.ObjectId(body.organizationId);
    const membership = await OrganizationMember.findOne({ organizationId, userId: user.id, isActive: true });
    if (!membership || !["org_owner", "org_admin"].includes(normalizeOrgRole(membership.role)) || membership.assignedPropertyIds?.length) return createErrorResponse("Only an organization administrator can add a sector", 403);
    const organization = await Organization.findOne({ _id: organizationId, status: "active" });
    if (!organization) return createErrorResponse("Organization not found", 404);
    const plan: PlanTier = isPlanTier(organization.plan) ? organization.plan : "essential";
    const enabled = organization.enabledSectors as PropertySector[];
    const check = checkSectorsToAdd(plan, enabled, [body.sector], organization.extraSectorSlots ?? 0);
    if (!check.ok) return createErrorResponse(check.reason, check.reason === "already_enabled" ? 409 : 403, check.reason === "sector_not_in_plan" ? PLAN_MESSAGE : undefined);

    const entitlements = entitlementsForSectors([body.sector]).filter((entry) => !(organization.enabledModules as string[]).includes(entry.moduleId));
    for (const { moduleId, source } of entitlements) {
      await ModuleEntitlement.updateOne({ organizationId, moduleId }, { $set: { source, enabled: true } }, { upsert: true });
    }
    await Organization.updateOne({ _id: organizationId }, { $addToSet: { enabledSectors: body.sector, enabledModules: { $each: entitlements.map((entry) => entry.moduleId) } } });
    await OrganizationMember.updateOne({ _id: membership._id }, { $addToSet: { allowedSectors: body.sector } });
    const activeWorkspace = await selectWorkspace(user.id, String(organizationId), body.sector);
    return createSuccessResponse({ organizationId: String(organizationId), activeWorkspace }, "Sector added", 201);
  }

  if (body.action === "list-members" || body.action === "add-member" || body.action === "remove-member") {
    if (typeof body.organizationId !== "string" || !/^[a-f\d]{24}$/i.test(body.organizationId)) return createErrorResponse("Invalid request", 400);
    const organizationId = new mongoose.Types.ObjectId(body.organizationId);
    const caller = await OrganizationMember.findOne({ organizationId, userId: user.id, isActive: true }).lean();
    if (!caller || !["org_owner", "org_admin"].includes(normalizeOrgRole(caller.role)) || caller.assignedPropertyIds?.length) return createErrorResponse("Only an organization administrator can manage the team", 403);
    const organization = await Organization.findOne({ _id: organizationId, status: "active" }).lean();
    if (!organization) return createErrorResponse("Organization not found", 404);

    if (body.action === "list-members") {
      const members = await OrganizationMember.find({ organizationId, isActive: true }).lean();
      const people = await Promise.all(members.map(async (member) => {
        const person = await getAuthUserById(member.userId);
        return { userId: member.userId, name: person?.name ?? "", email: person?.email ?? "", role: normalizeOrgRole(member.role), sectors: member.allowedSectors, assignedPropertyIds: member.assignedPropertyIds ?? [] };
      }));
      return createSuccessResponse({ members: people });
    }

    async function saveMembership(targetId: string, changes: { isActive: boolean; role?: string; allowedSectors?: string[]; assignedPropertyIds?: string[] }) {
      return OrganizationMember.db.transaction(async session => {
        const before = await OrganizationMember.findOneAndUpdate(
          { organizationId, userId: targetId, role: { $ne: "org_owner" }, ...(changes.isActive ? {} : { isActive: true }) },
          { $set: changes },
          { session, upsert: changes.isActive, returnDocument: "before" },
        ).select("role isActive allowedSectors assignedPropertyIds -_id").lean();
        if (!before && !changes.isActive) return false;
        await auditService.logEvent({
          category: AuditCategory.USER_MANAGEMENT,
          action: changes.isActive ? (before ? AuditAction.UPDATE : AuditAction.CREATE) : AuditAction.DELETE,
          description: changes.isActive ? "Organization membership saved" : "Organization membership revoked",
          resourceType: "organization",
          resourceId: String(organizationId),
          details: { targetId },
          oldValues: before ?? {},
          newValues: changes,
          tags: ["organization", "membership"],
        }, auditService.extractContextFromRequest(request, user), session);
        return true;
      });
    }

    if (body.action === "add-member") {
      const parsed = parseMemberInput(body, organization.enabledSectors as PropertySector[]);
      if (!parsed.ok) return createErrorResponse(parsed.error, 400);
      // La même réponse pour « inconnu », « inactif » ou « locataire » : on ne révèle pas quels courriels ont un compte.
      const person = await getAuthUserByEmail(parsed.value.email);
      const eligible = person && person.isActive !== false && !person.isLocked && !person.deletedAt && person.role !== "tenant" && (!person.approvalStatus || person.approvalStatus === "approved");
      if (!eligible) return createErrorResponse("user_not_eligible", 404, "This person needs an approved Bendo account that is not a tenant account");
      if (person.id === user.id) return createErrorResponse("cannot_change_own_membership", 400);
      const previous = await OrganizationMember.findOne({ organizationId, userId: person.id }).select("role assignedPropertyIds allowedSectors").lean();
      if (previous?.role === "org_owner") return createErrorResponse("owner_protected", 403);
      if (previous && body.assignedPropertyIds === undefined && previous.assignedPropertyIds.length) return createErrorResponse("explicit_property_scope_required", 400);
      if (previous && body.sectors === undefined && parsed.value.sectors.some(sector => !previous.allowedSectors.includes(sector))) return createErrorResponse("explicit_sector_scope_required", 400);
      if (parsed.value.assignedPropertyIds.length > 0) {
        const known = await SectorProperty.countDocuments({ _id: { $in: parsed.value.assignedPropertyIds }, organizationId, sector: { $in: parsed.value.sectors } });
        if (known !== parsed.value.assignedPropertyIds.length) return createErrorResponse("invalid_properties", 400);
      }
      await saveMembership(person.id, { role: parsed.value.role, allowedSectors: parsed.value.sectors, assignedPropertyIds: parsed.value.assignedPropertyIds, isActive: true });
      return createSuccessResponse({ userId: person.id, email: person.email, role: parsed.value.role, sectors: parsed.value.sectors }, "Member saved", 201);
    }

    if (typeof body.userId !== "string" || body.userId.length === 0 || body.userId.length > 100) return createErrorResponse("Invalid request", 400);
    const members = await OrganizationMember.find({ organizationId }).lean();
    const removable = canRemoveMember(members.map((member) => ({ userId: member.userId, role: normalizeOrgRole(member.role), isActive: member.isActive })), body.userId, user.id);
    if (!removable.ok) return createErrorResponse(removable.reason, removable.reason === "not_found" ? 404 : 409);
    if (!await saveMembership(body.userId, { isActive: false })) return createErrorResponse("not_found", 404);
    return createSuccessResponse({ userId: body.userId, removed: true });
  }

  if (body.action === "set-plan") {
    // Facturation simulée : seul un administrateur Bendo change l'abonnement d'une organisation.
    return updatePlatformPlan(user, request, body.organizationId, body.plan, body.extraSectorSlots);
  }

  return createErrorResponse("Unsupported workspace action", 400);
});
