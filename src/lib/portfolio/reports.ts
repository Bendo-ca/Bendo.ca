/**
 * Rapport financier du portefeuille : une ligne par secteur, une ligne de total.
 *
 * Fichier « pur » (ni base de données, ni React) : le serveur lui donne les lignes déjà filtrées par propriétaire,
 * organisation, abonnement et rôle (voir `loadPortfolio`), il rend des montants en cents.
 *
 * Définitions, affichées telles quelles dans la page :
 * - Facturé : somme des frais dont l'échéance tombe dans la période, hors frais annulés.
 * - Encaissé : la part déjà payée de ces mêmes frais (par échéance ; les encaissements par date de paiement sont dans payments.ts).
 * - À recevoir : facturé moins encaissé, pour les frais ouverts ou en retard.
 * - En retard : la part à recevoir des frais dont l'échéance est passée.
 * - Dépenses : dépenses d'exploitation « inscrites » du moteur, datées dans la période. Elles ne sont connues que pour les
 *   secteurs du moteur dont la personne lit les finances ; le résidentiel d'origine garde ses dépenses dans la
 *   comptabilité d'origine (elles ne sont pas encore reprises ici) : le rapport écrit alors « — », jamais 0.
 * - Taux d'occupation : espaces occupés sur espaces des immeubles gérés (archivés exclus), à la date du jour (pas sur la période).
 */
import type { PropertySector } from "@/lib/platform/catalog";
import type { PortfolioCharge, PortfolioProperty } from "./model";

export const REPORT_PERIODS = ["month", "quarter", "year", "last12"] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export function isReportPeriod(value: unknown): value is ReportPeriod {
  return typeof value === "string" && (REPORT_PERIODS as readonly string[]).includes(value);
}

/** Début inclus, fin exclue, au format AAAA-MM-JJ. */
export type DateRange = { from: string; to: string };

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDay(value: string): { y: number; m: number; d: number } | null {
  const match = DATE_ONLY.exec(value);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(Date.UTC(y, m - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d ? { y, m, d } : null;
}

const pad = (value: number) => String(value).padStart(2, "0");
const firstOfMonth = (year: number, month: number) => {
  // `month` peut sortir de 1..12 : on le ramène dans l'année voulue.
  const date = new Date(Date.UTC(year, month - 1, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-01`;
};

/** « Aujourd'hui » à Montréal, au format AAAA-MM-JJ (le serveur est en UTC : minuit y tombe cinq heures trop tôt ou trop tard). */
export function todayInQuebec(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function periodRange(period: ReportPeriod, today: string): DateRange {
  const day = parseDay(today);
  if (!day) throw new Error("invalid_today");
  switch (period) {
    case "month":
      return { from: firstOfMonth(day.y, day.m), to: firstOfMonth(day.y, day.m + 1) };
    case "quarter": {
      const startMonth = Math.floor((day.m - 1) / 3) * 3 + 1;
      return { from: firstOfMonth(day.y, startMonth), to: firstOfMonth(day.y, startMonth + 3) };
    }
    case "year":
      return { from: firstOfMonth(day.y, 1), to: firstOfMonth(day.y + 1, 1) };
    case "last12":
      return { from: firstOfMonth(day.y, day.m - 11), to: firstOfMonth(day.y, day.m + 1) };
  }
}

const inRange = (date: string | null | undefined, range: DateRange): boolean => {
  const day = typeof date === "string" ? date.slice(0, 10) : "";
  return DATE_ONLY.test(day) && day >= range.from && day < range.to;
};

export type ExpenseLine = { sector: PropertySector; date: string | null; amountCents: number };

export type ReportTotals = {
  billedCents: number;
  collectedCents: number;
  outstandingCents: number;
  overdueCents: number;
  chargeCount: number;
  spaces: number;
  occupiedSpaces: number;
  /** Null quand il n'y a aucun espace (une division par zéro ne dit rien). */
  occupancyRate: number | null;
  inPlaceMonthlyCents: number;
};

export type SectorReportLine = ReportTotals & {
  sector: PropertySector;
  /** Null : les dépenses de ce secteur ne sont pas connues ici (pas « zéro »). */
  expensesCents: number | null;
  /** Encaissé moins dépenses ; null quand les dépenses ne sont pas connues. */
  netCents: number | null;
};

export type PortfolioReport = {
  period: ReportPeriod;
  range: DateRange;
  today: string;
  lines: SectorReportLine[];
  total: ReportTotals & { expensesCents: number; netCents: number | null; expensesComplete: boolean };
};

export type ReportInput = {
  charges: readonly PortfolioCharge[];
  properties: readonly PortfolioProperty[];
  expenses: readonly ExpenseLine[];
  /** Secteurs dont les dépenses ont été lues (profil offrant les dépenses, finances lisibles par la personne). */
  expenseSectors: ReadonlySet<PropertySector>;
  period: ReportPeriod;
  today: string;
};

const emptyTotals = (): ReportTotals => ({
  billedCents: 0,
  collectedCents: 0,
  outstandingCents: 0,
  overdueCents: 0,
  chargeCount: 0,
  spaces: 0,
  occupiedSpaces: 0,
  occupancyRate: null,
  inPlaceMonthlyCents: 0,
});

const rate = (occupied: number, spaces: number): number | null => (spaces > 0 ? Math.round((occupied / spaces) * 1000) / 1000 : null);
const positive = (value: number) => (Number.isFinite(value) && value > 0 ? Math.round(value) : 0);

export function buildReport(input: ReportInput): PortfolioReport {
  const range = periodRange(input.period, input.today);
  const lines = new Map<PropertySector, ReportTotals>();
  const line = (sector: PropertySector) => {
    let found = lines.get(sector);
    if (!found) {
      found = emptyTotals();
      lines.set(sector, found);
    }
    return found;
  };
  /** Secteurs dont une ligne vient encore du résidentiel d'origine : leurs dépenses ne sont pas connues ici. */
  const legacySectors = new Set<PropertySector>();

  for (const charge of input.charges) {
    if (charge.source === "residential") legacySectors.add(charge.sector);
    const entry = line(charge.sector);
    if (charge.status === "void" || !inRange(charge.dueDate, range)) continue;
    const amount = positive(charge.amountCents);
    const paid = Math.min(positive(charge.paidCents), amount);
    entry.chargeCount += 1;
    entry.billedCents += amount;
    entry.collectedCents += paid;
    if (charge.status === "open" || charge.status === "overdue") entry.outstandingCents += amount - paid;
    if (charge.status === "overdue") entry.overdueCents += amount - paid;
  }

  for (const property of input.properties) {
    if (property.source === "residential") legacySectors.add(property.sector);
    const entry = line(property.sector);
    // Un immeuble archivé ne compte plus ; un immeuble « en attente d'approbation » (vitrine publique) reste un immeuble géré.
    if (property.status === "archived") continue;
    entry.spaces += property.spaces;
    entry.occupiedSpaces += Math.min(property.occupiedSpaces, property.spaces);
    entry.inPlaceMonthlyCents += positive(property.inPlaceMonthlyCents);
  }

  const expenseBySector = new Map<PropertySector, number>();
  for (const expense of input.expenses) {
    if (!inRange(expense.date, range)) continue;
    expenseBySector.set(expense.sector, (expenseBySector.get(expense.sector) ?? 0) + positive(expense.amountCents));
    line(expense.sector);
  }

  const result: SectorReportLine[] = [...lines.entries()].map(([sector, totals]) => {
    const known = input.expenseSectors.has(sector) && !legacySectors.has(sector);
    const expensesCents = known ? expenseBySector.get(sector) ?? 0 : null;
    return {
      ...totals,
      occupancyRate: rate(totals.occupiedSpaces, totals.spaces),
      sector,
      expensesCents,
      netCents: expensesCents === null ? null : totals.collectedCents - expensesCents,
    };
  });
  result.sort((a, b) => b.billedCents - a.billedCents || b.spaces - a.spaces || a.sector.localeCompare(b.sector));

  const total = result.reduce<ReportTotals>((sum, entry) => ({
    billedCents: sum.billedCents + entry.billedCents,
    collectedCents: sum.collectedCents + entry.collectedCents,
    outstandingCents: sum.outstandingCents + entry.outstandingCents,
    overdueCents: sum.overdueCents + entry.overdueCents,
    chargeCount: sum.chargeCount + entry.chargeCount,
    spaces: sum.spaces + entry.spaces,
    occupiedSpaces: sum.occupiedSpaces + entry.occupiedSpaces,
    occupancyRate: null,
    inPlaceMonthlyCents: sum.inPlaceMonthlyCents + entry.inPlaceMonthlyCents,
  }), emptyTotals());
  const expensesComplete = result.every((entry) => entry.expensesCents !== null);
  const knownExpenses = result.reduce((sum, entry) => sum + (entry.expensesCents ?? 0), 0);
  return {
    period: input.period,
    range,
    today: input.today,
    lines: result,
    total: {
      ...total,
      occupancyRate: rate(total.occupiedSpaces, total.spaces),
      expensesCents: knownExpenses,
      // Un résultat total n'a de sens que si les dépenses de tous les secteurs sont connues.
      netCents: expensesComplete ? total.collectedCents - knownExpenses : null,
      expensesComplete,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Export CSV (ouvrable dans Excel : séparateur « ; », virgule décimale, BOM UTF-8)

export const csvCents = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2).replace(".", ","));
const percentToText = (value: number | null) => (value === null ? "" : (value * 100).toFixed(1).replace(".", ","));

/** Une cellule de texte ne peut pas commencer par un caractère que le tableur lirait comme une formule. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function reportToCsv(report: PortfolioReport, sectorName: (sector: PropertySector) => string, lang: "fr" | "en"): string {
  const header = lang === "fr"
    ? ["Secteur", "Facturé ($)", "Encaissé ($)", "À recevoir ($)", "En retard ($)", "Dépenses ($)", "Encaissé moins dépenses ($)", "Espaces", "Occupés", "Taux d'occupation (%)", "Loyers en place par mois ($)", "Début", "Fin (exclue)"]
    : ["Sector", "Billed ($)", "Collected ($)", "Receivable ($)", "Overdue ($)", "Expenses ($)", "Collected minus expenses ($)", "Spaces", "Occupied", "Occupancy rate (%)", "In-place rent per month ($)", "From", "To (excluded)"];
  const row = (name: string, entry: ReportTotals & { expensesCents: number | null; netCents: number | null }) => [
    csvCell(name),
    csvCents(entry.billedCents),
    csvCents(entry.collectedCents),
    csvCents(entry.outstandingCents),
    csvCents(entry.overdueCents),
    csvCents(entry.expensesCents),
    csvCents(entry.netCents),
    String(entry.spaces),
    String(entry.occupiedSpaces),
    percentToText(entry.occupancyRate),
    csvCents(entry.inPlaceMonthlyCents),
    report.range.from,
    report.range.to,
  ].join(";");
  const lines = [header.join(";"), ...report.lines.map((entry) => row(sectorName(entry.sector), entry)), row("Total", { ...report.total, expensesCents: report.total.expensesComplete ? report.total.expensesCents : null })];
  return `\ufeff${lines.join("\r\n")}\r\n`;
}
