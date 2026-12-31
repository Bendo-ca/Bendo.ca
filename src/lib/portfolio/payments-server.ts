import "server-only";

import type { AuthenticatedAccessUser } from "@/lib/api-utils";
import { roleAllows } from "@/lib/platform/access";
import { resolveSectorAccess } from "@/lib/platform/sector-access-server";
import { listWorkspacesForUser } from "@/lib/platform/workspace-server";
import { getSectorProfile } from "@/lib/sectors/profiles";
import { baseFilter } from "@/lib/sectors/server";
import SectorCharge from "@/models/SectorCharge";
import SectorParty from "@/models/SectorParty";
import SectorProperty from "@/models/SectorProperty";
import { buildPayments, type PaymentChargeInput, type PaymentsReport } from "./payments";
import { periodRange, todayInQuebec, type DateRange, type ReportPeriod } from "./reports";

const CAP = 5000;

export type PaymentsLoad = PaymentsReport & {
  period: ReportPeriod;
  range: DateRange;
  today: string;
  truncated: boolean;
  denied: Array<{ sector: string; reason: string }>;
};

type Doc = Record<string, unknown>;

/**
 * Encaissements des secteurs du moteur. Mêmes portes que le rapport financier : zone « rapports » ET zone « finances » en
 * lecture, puis `baseFilter` (organisation, secteur, immeubles assignés). Le résidentiel d'origine garde ses paiements dans
 * la Comptabilité d'origine : il n'est pas repris ici.
 */
export async function loadPayments(user: AuthenticatedAccessUser, period: ReportPeriod, now = new Date()): Promise<PaymentsLoad> {
  const today = todayInQuebec(now);
  const range = periodRange(period, today);
  const from = new Date(`${range.from}T00:00:00.000Z`);
  const to = new Date(`${range.to}T00:00:00.000Z`);
  const denied: PaymentsLoad["denied"] = [];
  const inputs: PaymentChargeInput[] = [];
  let truncated = false;

  const workspaces = await listWorkspacesForUser(user.id);
  for (const sector of new Set(workspaces.map((workspace) => workspace.sector))) {
    const profile = getSectorProfile(sector);
    if (!profile) continue;
    const reporting = await resolveSectorAccess(user, sector, "reporting", "read");
    const access = reporting.ok ? await resolveSectorAccess(user, sector, "finance", "read") : reporting;
    if (!access.ok) {
      denied.push({ sector, reason: access.reason });
      continue;
    }
    const ctx = access.context;
    const charges = (await SectorCharge.find({
      ...baseFilter(ctx, "charges"),
      $or: [
        // Présélection large (un frais peut avoir des paiements avant et après) : buildPayments applique la période à chaque ligne.
        { "payments.paidOn": { $gte: from, $lt: to } },
        // Frais payés avant le journal : leur date est déduite (ou signalée comme inconnue) par buildPayments.
        { "payments.0": { $exists: false }, $or: [{ paidCents: { $gt: 0 } }, { status: "paid" }] },
        // Lignes d'ouverture : leur date peut être inconnue (buildPayments écarte celles d'une autre période).
        { "payments.source": "opening" },
      ],
    })
      .select("kind description status amountCents paidCents paidAt payments partyId propertyId")
      .sort({ dueDate: -1 })
      .limit(CAP)
      .lean()) as unknown as Doc[];
    if (charges.length >= CAP) truncated = true;

    const ids = (key: string) => [...new Set(charges.map((charge) => String(charge[key] ?? "")).filter(Boolean))];
    const [properties, parties] = await Promise.all([
      roleAllows(ctx.role, "assets", "read") ? SectorProperty.find({ $and: [baseFilter(ctx, "properties"), { _id: { $in: ids("propertyId") } }] }).select("name").lean() : [],
      roleAllows(ctx.role, "occupancy", "read") ? SectorParty.find({ $and: [baseFilter(ctx, "parties"), { _id: { $in: ids("partyId") } }] }).select("name").lean() : [],
    ]);
    const names = (docs: unknown) => new Map((docs as Doc[]).map((doc) => [String(doc._id), String(doc.name ?? "")]));
    const propertyNames = names(properties);
    const partyNames = names(parties);
    for (const charge of charges) {
      const kind = String(charge.kind ?? "");
      inputs.push({
        charge,
        sector,
        organizationName: ctx.organizationName,
        kind: profile.chargeKinds.find((candidate) => candidate.id === kind)?.label ?? { fr: kind, en: kind },
        partyName: partyNames.get(String(charge.partyId ?? "")) || null,
        propertyName: propertyNames.get(String(charge.propertyId ?? "")) || null,
      });
    }
  }
  return { ...buildPayments(inputs, range), period, range, today, truncated, denied };
}
