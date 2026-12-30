import "server-only";

import type { AuthenticatedAccessUser } from "@/lib/api-utils";
import type { PropertySector } from "@/lib/platform/catalog";
import { resolveSectorAccess } from "@/lib/platform/sector-access-server";
import { listWorkspacesForUser } from "@/lib/platform/workspace-server";
import { getSectorProfile } from "@/lib/sectors/profiles";
import { baseFilter } from "@/lib/sectors/server";
import SectorRecord from "@/models/SectorRecord";
import { loadPortfolio } from "./server";
import { buildReport, periodRange, todayInQuebec, type ExpenseLine, type PortfolioReport, type ReportPeriod } from "./reports";

const CAP = 5000;

export type ReportLoad = {
  report: PortfolioReport;
  truncated: boolean;
  /** Secteurs que la personne a, mais dont une partie du rapport est refusée (rôle, abonnement, module). */
  denied: Array<{ sector: string; reason: string }>;
};

/**
 * Rapport financier de tous les secteurs de la personne. Il ne lit rien directement : les frais et les immeubles viennent
 * de `loadPortfolio` (donc de la même isolation que les listes), et les dépenses d'exploitation du moteur ne sont lues que
 * pour les secteurs dont le profil les offre et dont la personne lit les finances. En plus, un secteur du moteur n'entre
 * dans le rapport que si le rôle de la personne lit la zone « rapports » (`reporting`) : un lecteur simple voit les listes,
 * pas les rapports. Le résidentiel d'origine, réservé aux propriétaires et à l'administrateur, n'a pas ce rôle de secteur.
 */
export async function loadReport(user: AuthenticatedAccessUser, period: ReportPeriod, now = new Date()): Promise<ReportLoad> {
  const today = todayInQuebec(now);
  const range = periodRange(period, today);
  const [charges, properties] = await Promise.all([loadPortfolio(user, "charges", now), loadPortfolio(user, "properties", now)]);

  const expenses: ExpenseLine[] = [];
  const expenseSectors = new Set<PropertySector>();
  let truncated = charges.truncated || properties.truncated;
  const denied = new Map<string, string>();
  for (const entry of [...charges.denied, ...properties.denied]) denied.set(entry.sector, entry.reason);

  const workspaces = await listWorkspacesForUser(user.id);
  const sectors = [...new Set(workspaces.map((workspace) => workspace.sector))].filter((sector) => getSectorProfile(sector));
  const reportable = new Set<string>();
  for (const sector of sectors) {
    const access = await resolveSectorAccess(user, sector, "reporting", "read");
    if (access.ok) reportable.add(sector);
    else denied.set(sector, access.reason);
  }
  const allowed = <T extends { source: string; sector: string }>(rows: readonly T[]): T[] => rows.filter((row) => row.source === "residential" || reportable.has(row.sector));

  for (const sector of sectors) {
    if (!reportable.has(sector)) continue;
    const profile = getSectorProfile(sector);
    if (!profile?.records.some((record) => record.kind === "operating_expense")) continue;
    const access = await resolveSectorAccess(user, sector, "finance", "read");
    if (!access.ok) {
      denied.set(sector, access.reason);
      continue;
    }
    // Le résidentiel du moteur : dépenses connues. Le secteur est marqué « connu » même sans aucune dépense (zéro est une réponse).
    expenseSectors.add(sector);
    const records = (await SectorRecord.find({
      ...baseFilter(access.context, "records"),
      kind: "operating_expense",
      status: "posted",
      sortDate: { $gte: new Date(`${range.from}T00:00:00.000Z`), $lt: new Date(`${range.to}T00:00:00.000Z`) },
    })
      .select("data.amountCents data.expenseDate sortDate")
      .limit(CAP)
      .lean()) as unknown as Array<{ data?: Record<string, unknown>; sortDate?: Date }>;
    if (records.length >= CAP) truncated = true;
    for (const record of records) {
      const raw = record.data?.expenseDate;
      const date = typeof raw === "string" ? raw : record.sortDate ? record.sortDate.toISOString().slice(0, 10) : null;
      const cents = record.data?.amountCents;
      if (typeof cents === "number" && Number.isFinite(cents)) expenses.push({ sector, date, amountCents: cents });
    }
  }

  const report = buildReport({ charges: allowed(charges.rows), properties: allowed(properties.rows), expenses, expenseSectors, period, today });
  return { report, truncated, denied: [...denied.entries()].map(([sector, reason]) => ({ sector, reason })) };
}
