import { createSuccessResponse, withAccessAndDB, type AuthenticatedAccessUser } from "@/lib/api-utils";
import { planAllows } from "@/lib/platform/plans";
import { resolveSectorAccess } from "@/lib/platform/sector-access-server";
import { listWorkspacesForUser } from "@/lib/platform/workspace-server";
import { loadDashboardInput } from "@/lib/sectors/actions";
import { computeDashboard } from "@/lib/sectors/dashboard";
import { getSectorProfile } from "@/lib/sectors/profiles";

export const dynamic = "force-dynamic";

/**
 * Vue d'ensemble : un résumé par secteur auquel la personne a accès. Chaque secteur est vérifié séparément
 * (organisation, abonnement, rôle). Les totaux tous secteurs confondus ne sont calculés que si l'abonnement
 * inclut la consolidation, et jamais entre organisations différentes.
 */
export const GET = withAccessAndDB({})(async (user: AuthenticatedAccessUser) => {
  const workspaces = await listWorkspacesForUser(user.id);
  const sectors = [];
  for (const workspace of workspaces) {
    const profile = getSectorProfile(workspace.sector);
    if (!profile) {
      sectors.push({ sector: workspace.sector, organizationId: workspace.organizationId, organizationName: workspace.organizationName, legacy: true, href: "/dashboard" });
      continue;
    }
    const access = await resolveSectorAccess(user, workspace.sector, "reporting", "read");
    // resolveSectorAccess choisit l'organisation active ; on ne résume que celle qui correspond à cet espace.
    if (!access.ok) {
      sectors.push({ sector: workspace.sector, organizationId: workspace.organizationId, organizationName: workspace.organizationName, denied: access.reason });
      continue;
    }
    if (access.context.organizationId !== workspace.organizationId) continue;
    const input = await loadDashboardInput(access.context, profile, new Date());
    const dashboard = computeDashboard(input);
    sectors.push({
      sector: workspace.sector,
      organizationId: workspace.organizationId,
      organizationName: workspace.organizationName,
      plan: access.context.plan,
      name: profile.name,
      counts: dashboard.counts,
      occupancy: dashboard.occupancy,
      receivables: dashboard.receivables,
      alerts: dashboard.alerts,
      truncated: input.truncated,
    });
  }

  // Totaux : une seule organisation à la fois, et seulement si son abonnement le permet.
  const byOrganization = new Map<string, typeof sectors>();
  for (const entry of sectors) byOrganization.set(entry.organizationId, [...(byOrganization.get(entry.organizationId) ?? []), entry]);
  const consolidated = [];
  for (const [organizationId, entries] of byOrganization) {
    const ready = entries.filter((entry): entry is typeof entry & { plan: string; occupancy: NonNullable<ReturnType<typeof computeDashboard>["occupancy"]>; receivables: ReturnType<typeof computeDashboard>["receivables"] } => "occupancy" in entry && "plan" in entry);
    if (ready.length < 2 || !planAllows(ready[0].plan, "multi_entity_consolidation", "advanced")) continue;
    consolidated.push({
      organizationId,
      organizationName: ready[0].organizationName,
      sectors: ready.map((entry) => entry.sector),
      totalSpaces: ready.reduce((total, entry) => total + entry.occupancy.availableSpaces, 0),
      occupiedSpaces: ready.reduce((total, entry) => total + entry.occupancy.occupiedSpaces, 0),
      inPlaceMonthlyCents: ready.reduce((total, entry) => total + entry.occupancy.inPlaceMonthlyCents, 0),
      openReceivablesCents: ready.reduce((total, entry) => total + entry.receivables.openCents, 0),
      overdueReceivablesCents: ready.reduce((total, entry) => total + entry.receivables.overdueCents, 0),
      currency: "CAD",
    });
  }
  return createSuccessResponse({ sectors, consolidated });
});
