/**
 * Résumé du résidentiel d'origine pour la vue d'ensemble (fonction pure).
 * Les propriétés d'origine ne sont rattachées à aucune organisation : elles appartiennent à un propriétaire.
 * Les règles de comptage sont celles de l'ancien tableau de bord (nombre de logements, logements occupés) pour que les
 * chiffres des deux écrans concordent. Les montants de l'ancien module sont en dollars ; ce résumé les rend en cents,
 * comme les secteurs, pour que les cartes soient comparables.
 */

export type ResidentialPropertyLite = {
  isMultiUnit?: boolean;
  totalUnits?: number;
  units?: Array<{ status?: string; rentAmount?: number }>;
};

export type ResidentialInvoiceLite = { balanceRemaining?: number; dueDate?: Date | string | null };

export type ResidentialSummaryInput = {
  properties: ResidentialPropertyLite[];
  activeLeases: number;
  expiringLeases: number;
  openInvoices: ResidentialInvoiceLite[];
  now: Date;
};

export type ResidentialSummary = {
  properties: number;
  units: number;
  occupiedUnits: number;
  occupancyPct: number;
  inPlaceMonthlyCents: number;
  openReceivablesCents: number;
  overdueReceivablesCents: number;
  activeLeases: number;
  expiringLeases: number;
  alerts: Array<{ id: "overdue_invoices" | "expiring_leases"; severity: "high" | "medium"; count: number }>;
};

const OCCUPIED = "occupied";

const toCents = (dollars: unknown): number => {
  const value = typeof dollars === "number" && Number.isFinite(dollars) ? dollars : 0;
  return Math.round(value * 100);
};

export function summarizeResidential(input: ResidentialSummaryInput): ResidentialSummary {
  let units = 0;
  let occupiedUnits = 0;
  let inPlaceMonthlyCents = 0;
  for (const property of input.properties) {
    units += property.isMultiUnit ? property.units?.length || property.totalUnits || 1 : 1;
    for (const unit of property.units ?? []) {
      if (unit?.status === OCCUPIED) {
        occupiedUnits += 1;
        inPlaceMonthlyCents += Math.max(0, toCents(unit.rentAmount));
      }
    }
  }

  let openReceivablesCents = 0;
  let overdueReceivablesCents = 0;
  let overdueCount = 0;
  for (const invoice of input.openInvoices) {
    const balance = toCents(invoice.balanceRemaining);
    if (balance <= 0) continue;
    openReceivablesCents += balance;
    const due = invoice.dueDate ? new Date(invoice.dueDate) : null;
    if (due && !Number.isNaN(due.getTime()) && due.getTime() < input.now.getTime()) {
      overdueReceivablesCents += balance;
      overdueCount += 1;
    }
  }

  const alerts: ResidentialSummary["alerts"] = [];
  if (overdueCount > 0) alerts.push({ id: "overdue_invoices", severity: "high", count: overdueCount });
  if (input.expiringLeases > 0) alerts.push({ id: "expiring_leases", severity: "medium", count: input.expiringLeases });

  return {
    properties: input.properties.length,
    units,
    occupiedUnits,
    // Un logement occupé peut dépasser le total si les données d'origine sont incohérentes : on plafonne à 100 %.
    occupancyPct: units > 0 ? Math.min(100, Math.round((occupiedUnits / units) * 1000) / 10) : 0,
    inPlaceMonthlyCents,
    openReceivablesCents,
    overdueReceivablesCents,
    activeLeases: input.activeLeases,
    expiringLeases: input.expiringLeases,
    alerts,
  };
}
