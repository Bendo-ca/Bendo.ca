/**
 * Indicateurs de tableau de bord de chaque secteur, calculés à partir des données chargées (fonction pure).
 * Les montants restent en cents. Chaque indicateur porte son unité pour que l'écran sache le présenter.
 */
import type { PropertySector } from "@/lib/platform/catalog";
import { SECTOR_NAMES, occupyingStatusIds } from "./profiles";
import {
  addDays,
  averageDurationMonths,
  daysBetween,
  occupancyStats,
  receivables,
  rolloverByYear,
  startOfUtcDay,
  weightedAverageLeaseExpiryYears,
  type AgreementLite,
  type ChargeLite,
  type SpaceLite,
} from "./calc/common";
import { camReconciliation, capRatePct } from "./calc/commercial";
import { budgetVariance, reserveProjection, requiredAnnualContributionCents, validateShares } from "./calc/condominiums";
import { delinquencyRatePct, revenuePerAvailableSqftYearCents } from "./calc/self-storage";
import { dockUtilizationPct, energyIntensityKwhPerSqftYear, operatingExpenseRecoveryPct, replacementForecast, serviceStatus } from "./calc/industrial";
import { guarantorCompletionPct, preLeasingPct, renewalRatePct, revenuePerBedCents, turnoverCostPerMoveOutCents } from "./calc/student";
import { averageLengthOfStayDays, revenuePerResidentCents, staffingRequirement, upcomingAdmissions } from "./calc/senior";
import { hospitalityStats } from "./calc/hospitality";
import { parseDateOnly } from "./validation";
import type { Label, SectorProfile } from "./types";

export type KpiUnit = "cents" | "pct" | "count" | "years" | "months" | "days" | "hours" | "cents_per_sqft_year" | "kwh_per_sqft_year" | "nights";
export type Kpi = { id: string; label: Label; value: number; unit: KpiUnit; breakdown?: { key: string; value: number }[] };
export type Alert = { id: string; level: "info" | "warning" | "critical"; label: Label; count: number };

export type DashboardInput = {
  profile: SectorProfile;
  asOf: Date;
  properties: { id: string; name: string; areaSqft?: number; attributes: Record<string, unknown> }[];
  spaces: (SpaceLite & { code: string; spaceType: string; attributes: Record<string, unknown> })[];
  agreements: (AgreementLite & { terms: Record<string, unknown>; partyName: string })[];
  charges: ChargeLite[];
  parties: { id: string; kind: string; attributes: Record<string, unknown> }[];
  records: { kind: string; status: string; data: Record<string, unknown>; sortDate?: Date | null; spaceId?: string; propertyId?: string }[];
};

const L = (fr: string, en: string): Label => ({ fr, en });
const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const kpi = (id: string, fr: string, en: string, value: number, unit: KpiUnit, breakdown?: Kpi["breakdown"]): Kpi => ({ id, label: L(fr, en), value: Math.round(value * 100) / 100, unit, ...(breakdown ? { breakdown } : {}) });
const dateOf = (value: unknown): Date | null => parseDateOnly(typeof value === "string" ? value.slice(0, 10) : undefined);
const within = (date: Date | null | undefined, from: Date, to: Date) => !!date && date >= from && date < to;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function recordsOf(input: DashboardInput, kind: string, ...statuses: string[]) {
  return input.records.filter((record) => record.kind === kind && (statuses.length === 0 || statuses.includes(record.status)));
}

export function computeDashboard(input: DashboardInput) {
  const { profile, asOf } = input;
  const occupying = occupyingStatusIds(profile);
  const options = { occupyingStatuses: occupying, capacityIsBeds: profile.capacityIsBeds };
  const occupancy = occupancyStats(input.spaces, input.agreements, asOf, options);
  const money = receivables(input.charges, asOf);
  const today = startOfUtcDay(asOf);
  const yearAgo = addDays(today, -365);
  const in30 = addDays(today, 30);
  const sector = profile.sector as PropertySector;

  const kpis: Kpi[] = [
    kpi("occupancy", "Taux d'occupation", "Occupancy rate", occupancy.physicalOccupancyPct, "pct"),
    kpi("vacant", "Espaces vacants", "Vacant spaces", occupancy.vacantSpaces, "count"),
    kpi("inPlaceRevenue", "Revenus mensuels en place", "Monthly in-place revenue", occupancy.inPlaceMonthlyCents, "cents"),
    kpi("outstanding", "Soldes à recevoir", "Outstanding receivables", money.openCents, "cents"),
    kpi("overdue", "Montants en retard", "Overdue amounts", money.overdueCents, "cents"),
    kpi("collectionRate", "Taux de recouvrement", "Collection rate", money.collectionRatePct, "pct"),
  ];
  const alerts: Alert[] = [];

  const overdueCount = input.charges.filter((charge) => charge.status === "pending" && charge.amountCents > charge.paidCents && startOfUtcDay(charge.dueDate) < today).length;
  if (overdueCount > 0) alerts.push({ id: "overdue_charges", level: "warning", label: L("Montants en retard de paiement", "Overdue payments"), count: overdueCount });
  const ending = input.agreements.filter((agreement) => occupying.includes(agreement.status) && agreement.endDate && within(agreement.endDate, today, addDays(today, 90))).length;
  if (ending > 0 && !["hospitality"].includes(sector)) alerts.push({ id: "ending_soon", level: "info", label: L("Ententes qui se terminent d'ici 90 jours", "Agreements ending within 90 days"), count: ending });
  const openWork = recordsOf(input, "work_order", "open", "in_progress");
  if (openWork.length > 0) alerts.push({ id: "open_work", level: "info", label: L("Bons de travail ouverts", "Open work orders"), count: openWork.length });
  const expiring = input.records.filter((record) => {
    const expiry = dateOf(record.data.expiryDate ?? record.data.sdsExpiry);
    return expiry && expiry < in30 && !["archived", "void", "done"].includes(record.status) && record.kind !== "service_contract";
  });
  if (expiring.length > 0) alerts.push({ id: "expiring_documents", level: "warning", label: L("Documents ou assurances expirés ou qui expirent d'ici 30 jours", "Documents or insurance expired or expiring within 30 days"), count: expiring.length });

  const expensesLastYear = sum(recordsOf(input, "operating_expense", "posted").filter((record) => within(dateOf(record.data.expenseDate), yearAgo, addDays(today, 1))).map((record) => num(record.data.amountCents)));
  const inPlaceAnnual = occupancy.inPlaceMonthlyCents * 12;

  switch (sector) {
    case "commercial": {
      const buildingArea = sum(input.properties.map((property) => num(property.attributes.rentableAreaSqft) || num(property.areaSqft))) || occupancy.availableAreaSqft;
      const year = today.getUTCFullYear();
      const yearStart = new Date(Date.UTC(year, 0, 1));
      const yearEnd = new Date(Date.UTC(year + 1, 0, 1));
      const recoverable = sum(recordsOf(input, "operating_expense", "posted").filter((record) => record.data.recoverable === true && within(dateOf(record.data.expenseDate), yearStart, yearEnd)).map((record) => num(record.data.amountCents)));
      const tenants = input.agreements
        .filter((agreement) => !["draft", "cancelled"].includes(agreement.status))
        .map((agreement) => {
          const space = input.spaces.find((candidate) => candidate.id === agreement.spaceId);
          const start = agreement.startDate > yearStart ? agreement.startDate : yearStart;
          const end = agreement.endDate && agreement.endDate < yearEnd ? agreement.endDate : yearEnd;
          const days = Math.max(0, daysBetween(start, end));
          return { agreementId: agreement.id, areaSqft: space?.areaSqft ?? 0, monthsOccupied: Math.round((days / 365) * 12 * 100) / 100, estimatesPaidCents: sum(input.charges.filter((charge) => charge.agreementId === agreement.id && charge.kind === "cam" && charge.status !== "void").map((charge) => charge.paidCents)), capCents: typeof agreement.terms.camCapCents === "number" ? (agreement.terms.camCapCents as number) : undefined };
        });
      const cam = camReconciliation({ recoverableExpensesCents: recoverable, buildingAreaSqft: buildingArea, tenants });
      const noi = inPlaceAnnual - expensesLastYear;
      const value = sum(input.properties.map((property) => num(property.attributes.valueCents)));
      kpis.push(
        kpi("revenuePerSqft", "Revenu par pied carré (annuel)", "Revenue per sq ft (annual)", occupancy.occupiedAreaSqft > 0 ? inPlaceAnnual / occupancy.occupiedAreaSqft : 0, "cents_per_sqft_year"),
        kpi("areaOccupancy", "Occupation selon la superficie", "Occupancy by area", occupancy.areaOccupancyPct, "pct"),
        kpi("wale", "Durée résiduelle moyenne pondérée des baux", "Weighted average lease expiry", weightedAverageLeaseExpiryYears(input.agreements, asOf, occupying), "years"),
        kpi("camRecovery", "Récupération des charges communes", "CAM recovery rate", cam.recoveryRatePct, "pct"),
        kpi("noi", "Revenu net d'exploitation (annualisé)", "Net operating income (annualized)", noi, "cents"),
        kpi("capRate", "Taux de capitalisation", "Capitalization rate", capRatePct(noi, value), "pct"),
        kpi("rollover", "Exposition au renouvellement (12 prochains mois)", "Lease rollover exposure (next 12 months)", rolloverByYear(input.agreements, asOf, occupying, 1).buckets[0].sharePct, "pct"),
        kpi("assetValue", "Valeur estimée des immeubles", "Estimated asset value", value, "cents"),
      );
      const missing = recordsOf(input, "insurance_certificate", "missing", "expired").length;
      if (missing > 0) alerts.push({ id: "tenant_insurance", level: "warning", label: L("Assurances de locataires manquantes ou expirées", "Missing or expired tenant insurance"), count: missing });
      break;
    }
    case "condominiums": {
      const year = today.getUTCFullYear();
      const reserveBalance = sum(recordsOf(input, "reserve_transaction", "posted").map((record) => (record.data.direction === "out" ? -1 : 1) * num(record.data.amountCents)));
      const budget: Record<string, number> = {};
      for (const record of recordsOf(input, "budget_line").filter((line) => num(line.data.year) === year && line.data.lineType === "expense")) {
        const key = String(record.data.category ?? "");
        budget[key] = (budget[key] ?? 0) + num(record.data.amountCents);
      }
      const actual: Record<string, number> = {};
      for (const record of recordsOf(input, "operating_expense", "posted").filter((expense) => dateOf(expense.data.expenseDate)?.getUTCFullYear() === year)) {
        const key = String(record.data.category ?? "");
        actual[key] = (actual[key] ?? 0) + num(record.data.amountCents);
      }
      const variance = budgetVariance(budget, actual);
      const budgetTotal = sum(variance.map((row) => row.budgetCents));
      const actualTotal = sum(variance.map((row) => row.actualCents));
      const studyByYear: Record<number, number> = {};
      for (const item of recordsOf(input, "reserve_study_item", "planned")) studyByYear[num(item.data.year)] = (studyByYear[num(item.data.year)] ?? 0) + num(item.data.estimatedCostCents);
      const contribution = sum(recordsOf(input, "budget_line").filter((line) => num(line.data.year) === year && line.data.lineType === "reserve").map((line) => num(line.data.amountCents)));
      const required = requiredAnnualContributionCents({ startYear: year, balanceCents: reserveBalance, expendituresByYear: studyByYear, years: 10 });
      const projection = reserveProjection({ startYear: year, balanceCents: reserveBalance, annualContributionCents: contribution, expendituresByYear: studyByYear, years: 10 });
      kpis.push(
        kpi("feeCollection", "Perception des frais de copropriété", "Condo fee collection", money.collectionRatePct, "pct"),
        kpi("reserveBalance", "Solde du fonds de prévoyance", "Reserve fund balance", reserveBalance, "cents"),
        kpi("budgetVariance", "Écart budgétaire (année en cours)", "Budget variance (current year)", budgetTotal > 0 ? ((actualTotal - budgetTotal) / budgetTotal) * 100 : 0, "pct"),
        kpi("upcomingMeetings", "Assemblées à venir (60 jours)", "Upcoming meetings (60 days)", recordsOf(input, "meeting", "scheduled").filter((record) => within(record.sortDate ?? null, today, addDays(today, 60))).length, "count"),
        kpi("activeProjects", "Projets en cours", "Active projects", recordsOf(input, "capex_project", "approved", "in_progress").length, "count"),
        kpi("maintenanceLiabilities", "Travaux d'entretien ouverts (coût estimé)", "Open maintenance (estimated cost)", sum(openWork.map((record) => num(record.data.costCents))), "cents"),
        kpi("requiredContribution", "Cotisation annuelle minimale au fonds", "Minimum annual reserve contribution", required, "cents"),
      );
      if (projection.some((row) => row.shortfall)) alerts.push({ id: "reserve_shortfall", level: "critical", label: L("Le fonds de prévoyance serait insuffisant dans la projection à 10 ans", "Reserve fund would run short in the 10-year projection"), count: projection.filter((row) => row.shortfall).length });
      const byProperty = new Map<string, { id: string; sharePercent: number }[]>();
      for (const space of input.spaces) {
        const list = byProperty.get(space.propertyId) ?? [];
        list.push({ id: space.id, sharePercent: num(space.attributes.ownershipSharePercent) });
        byProperty.set(space.propertyId, list);
      }
      const badShares = [...byProperty.values()].filter((units) => !validateShares(units).ok).length;
      if (badShares > 0) alerts.push({ id: "shares_not_100", level: "critical", label: L("Immeubles dont les quotes-parts ne totalisent pas 100 %", "Buildings whose ownership shares do not total 100%"), count: badShares });
      break;
    }
    case "self_storage": {
      const activeCustomers = new Set(input.agreements.filter((agreement) => occupying.includes(agreement.status)).map((agreement) => agreement.partyId ?? agreement.id));
      const overdueCustomers = new Set(
        input.charges.filter((charge) => charge.status === "pending" && charge.amountCents > charge.paidCents && startOfUtcDay(charge.dueDate) < today)
          .map((charge) => input.agreements.find((agreement) => agreement.id === charge.agreementId))
          .filter((agreement): agreement is NonNullable<typeof agreement> => !!agreement && occupying.includes(agreement.status))
          .map((agreement) => agreement.partyId ?? agreement.id),
      );
      const spend = recordsOf(input, "marketing_spend").filter((record) => within(dateOf(record.data.month), yearAgo, addDays(today, 1)));
      const newCustomers = sum(spend.map((record) => num(record.data.newCustomers)));
      const last30 = addDays(today, -30);
      kpis.push(
        kpi("physicalOccupancy", "Occupation physique", "Physical occupancy", occupancy.physicalOccupancyPct, "pct"),
        kpi("economicOccupancy", "Occupation économique", "Economic occupancy", occupancy.economicOccupancyPct, "pct"),
        kpi("revenuePerSqft", "Revenu par pied carré disponible (annuel)", "Revenue per available sq ft (annual)", revenuePerAvailableSqftYearCents(occupancy.inPlaceMonthlyCents, occupancy.availableAreaSqft, 1), "cents_per_sqft_year"),
        kpi("averageDuration", "Durée moyenne de location", "Average rental duration", averageDurationMonths(input.agreements.filter((agreement) => !["draft", "cancelled"].includes(agreement.status)), asOf), "months"),
        kpi("delinquencyRate", "Taux de retard de paiement", "Delinquency rate", delinquencyRatePct(activeCustomers.size, overdueCustomers.size), "pct"),
        kpi("moveIns", "Entrées (30 jours)", "Move-ins (30 days)", input.agreements.filter((agreement) => within(agreement.startDate, last30, addDays(today, 1)) && agreement.status !== "cancelled").length, "count"),
        kpi("moveOuts", "Sorties (30 jours)", "Move-outs (30 days)", input.agreements.filter((agreement) => agreement.status === "ended" && within(agreement.endDate ?? null, last30, addDays(today, 1))).length, "count"),
        kpi("acquisitionCost", "Coût d'acquisition par client (12 mois)", "Customer acquisition cost (12 months)", newCustomers > 0 ? sum(spend.map((record) => num(record.data.amountCents))) / newCustomers : 0, "cents"),
        kpi("revenuePerUnit", "Revenu par case occupée", "Revenue per occupied unit", occupancy.occupiedUnits > 0 ? occupancy.inPlaceMonthlyCents / occupancy.occupiedUnits : 0, "cents"),
      );
      const suspended = input.agreements.filter((agreement) => agreement.terms.accessStatus === "suspended" && occupying.includes(agreement.status)).length;
      if (suspended > 0) alerts.push({ id: "access_suspended", level: "warning", label: L("Clients dont l'accès est suspendu", "Customers with suspended access"), count: suspended });
      break;
    }
    case "industrial": {
      const equipment = recordsOf(input, "equipment", "in_service", "down");
      const overdueService = equipment.filter((record) => {
        const last = dateOf(record.data.lastServiceDate);
        const interval = num(record.data.serviceIntervalDays);
        return last && interval > 0 && serviceStatus(last, interval, asOf) === "overdue";
      }).length;
      const forecastDue = equipment.filter((record) => {
        const installed = dateOf(record.data.installDate);
        const lifespan = num(record.data.lifespanYears);
        return installed && lifespan > 0 && replacementForecast(installed, lifespan, asOf).remainingYears <= 2;
      }).length;
      const readings = recordsOf(input, "utility_reading").filter((record) => record.data.meter === "electricity" && within(dateOf(record.data.readingDate), yearAgo, addDays(today, 1)));
      const kwh = sum(readings.map((record) => num(record.data.quantity)));
      const days = sum(readings.map((record) => num(record.data.periodDays)));
      const docks = input.spaces.filter((space) => space.spaceType === "dock_door" && space.status !== "offline");
      const dockOpenHours = num(input.properties[0]?.attributes.dockOpenHoursPerDay) || 10;
      const from30 = addDays(today, -30);
      const bookings = recordsOf(input, "dock_booking", "scheduled", "arrived", "completed")
        .filter((record) => record.spaceId && typeof record.data.startAt === "string" && typeof record.data.endAt === "string")
        .map((record) => ({ resourceId: record.spaceId as string, start: new Date(`${record.data.startAt}:00.000Z`), end: new Date(`${record.data.endAt}:00.000Z`) }));
      const camCharged = sum(input.charges.filter((charge) => charge.kind === "cam" && charge.status !== "void" && within(charge.dueDate, yearAgo, addDays(today, 1))).map((charge) => charge.amountCents));
      kpis.push(
        kpi("revenuePerSqft", "Revenu par pied carré (annuel)", "Revenue per sq ft (annual)", occupancy.occupiedAreaSqft > 0 ? inPlaceAnnual / occupancy.occupiedAreaSqft : 0, "cents_per_sqft_year"),
        kpi("warehouseUtilization", "Utilisation des entrepôts", "Warehouse utilization", occupancy.areaOccupancyPct, "pct"),
        kpi("downtime", "Arrêts d'équipement (12 mois)", "Equipment downtime (12 months)", sum(recordsOf(input, "downtime_event").filter((record) => within(dateOf(record.data.startedOn), yearAgo, addDays(today, 1))).map((record) => num(record.data.hours))), "hours"),
        kpi("energyIntensity", "Intensité énergétique (électricité)", "Energy intensity (electricity)", energyIntensityKwhPerSqftYear(kwh, occupancy.availableAreaSqft, days), "kwh_per_sqft_year"),
        kpi("maintenanceCosts", "Coûts d'entretien (12 mois)", "Maintenance costs (12 months)", sum(input.records.filter((record) => record.kind === "work_order" && record.status === "done" && within(record.sortDate ?? null, yearAgo, addDays(today, 1))).map((record) => num(record.data.costCents))), "cents"),
        kpi("dockUtilization", "Utilisation des quais (30 jours)", "Dock utilization (30 days)", dockUtilizationPct(bookings, docks.length, from30, today, dockOpenHours), "pct"),
        kpi("replacementForecast", "Équipements à remplacer d'ici 2 ans", "Equipment due for replacement within 2 years", forecastDue, "count"),
        kpi("opexRecovery", "Récupération des charges d'exploitation", "Operating expense recovery", operatingExpenseRecoveryPct(camCharged, expensesLastYear), "pct"),
      );
      if (overdueService > 0) alerts.push({ id: "service_overdue", level: "warning", label: L("Équipements dont l'entretien est en retard", "Equipment with overdue service"), count: overdueService });
      break;
    }
    case "student_housing": {
      const beds = occupancy.availableUnits;
      const futureSigned = input.agreements.filter((agreement) => agreement.status === "active" && agreement.startDate > today).length;
      const students = input.agreements.filter((agreement) => occupying.includes(agreement.status));
      const lastYearEnded = input.agreements.filter((agreement) => agreement.status === "ended" && within(agreement.endDate ?? null, yearAgo, addDays(today, 1)));
      const renewed = input.agreements.filter((agreement) => typeof agreement.terms.renewalOf === "string" && within(agreement.startDate, yearAgo, addDays(today, 365))).length;
      const moveOuts = input.agreements.filter((agreement) => agreement.status === "ended" && within(agreement.endDate ?? null, yearAgo, addDays(today, 1))).length;
      const damages = sum(recordsOf(input, "damage_assessment", "assessed", "billed").filter((record) => within(dateOf(record.data.assessedOn), yearAgo, addDays(today, 1))).map((record) => num(record.data.costCents)));
      kpis.push(
        kpi("bedOccupancy", "Occupation des lits", "Bed occupancy", occupancy.physicalOccupancyPct, "pct"),
        kpi("preLeasing", "Préinscription (lits promis pour la prochaine période)", "Pre-leasing (beds committed for the next term)", preLeasingPct(futureSigned, beds), "pct"),
        kpi("applications", "Demandes reçues", "Applications received", recordsOf(input, "application").length, "count"),
        kpi("revenuePerBed", "Revenu par lit (mensuel)", "Revenue per bed (monthly)", revenuePerBedCents(occupancy.inPlaceMonthlyCents, beds), "cents"),
        kpi("upcomingMoveIns", "Emménagements à venir (30 jours)", "Upcoming move-ins (30 days)", input.agreements.filter((agreement) => agreement.status === "active" && within(agreement.startDate, today, in30)).length, "count"),
        kpi("guarantorCompletion", "Cautions complétées", "Guarantors completed", guarantorCompletionPct(students.filter((agreement) => agreement.terms.guarantorStatus === "signed").length, students.length), "pct"),
        kpi("renewalRate", "Taux de renouvellement", "Renewal rate", renewalRatePct(renewed, lastYearEnded.length + students.filter((agreement) => agreement.endDate && within(agreement.endDate, today, addDays(today, 365))).length), "pct"),
        kpi("turnoverCost", "Coût de rotation par départ (12 mois)", "Turnover cost per move-out (12 months)", turnoverCostPerMoveOutCents(damages, moveOuts), "cents"),
      );
      break;
    }
    case "senior_living": {
      const residents = occupancy.occupiedUnits;
      const ratio = num(input.properties.find((property) => num(property.attributes.residentsPerStaff) > 0)?.attributes.residentsPerStaff) || undefined;
      const services = sum(input.agreements.filter((agreement) => occupying.includes(agreement.status)).map((agreement) => num(agreement.terms.servicePackageCents) + num(agreement.terms.mealPlanCents)));
      const admissions = upcomingAdmissions(input.agreements, "pending", asOf, 30);
      kpis.push(
        kpi("availableRooms", "Chambres disponibles", "Available rooms", input.spaces.filter((space) => space.status !== "offline").length - occupancy.occupiedSpaces, "count"),
        kpi("occupiedBeds", "Lits occupés", "Occupied beds", residents, "count"),
        kpi("revenuePerResident", "Revenu par résident (mensuel)", "Revenue per resident (monthly)", revenuePerResidentCents(occupancy.inPlaceMonthlyCents + services, residents), "cents"),
        kpi("averageStay", "Durée moyenne de séjour", "Average length of stay", averageLengthOfStayDays(input.agreements.filter((agreement) => !["pending", "cancelled"].includes(agreement.status)), asOf), "days"),
        kpi("upcomingAdmissions", "Admissions à venir (30 jours)", "Upcoming admissions (30 days)", admissions.length, "count"),
        kpi("serviceRevenue", "Revenus de services et repas (mensuel)", "Service and meal revenue (monthly)", services, "cents"),
        kpi("staffingRequired", "Personnel requis (selon le ratio visé)", "Staffing required (target ratio)", staffingRequirement(residents, ratio), "count"),
        kpi("costPerResident", "Coût d'exploitation par résident (mensuel)", "Operating cost per resident (monthly)", residents > 0 ? expensesLastYear / 12 / residents : 0, "cents"),
      );
      const waiting = recordsOf(input, "waitlist_entry", "waiting").length;
      if (waiting > 0) alerts.push({ id: "waitlist", level: "info", label: L("Personnes sur la liste d'attente", "People on the waiting list"), count: waiting });
      const openIncidents = recordsOf(input, "incident_report", "open").length;
      if (openIncidents > 0) alerts.push({ id: "open_incidents", level: "warning", label: L("Incidents ouverts", "Open incidents"), count: openIncidents });
      break;
    }
    case "hospitality": {
      const from = addDays(today, -30);
      const stays = input.agreements.map((agreement) => ({ id: agreement.id, spaceId: agreement.spaceId, status: agreement.status, startDate: agreement.startDate, endDate: agreement.endDate ?? agreement.startDate, rateCents: agreement.rateCents, channel: typeof agreement.terms.channel === "string" ? agreement.terms.channel : undefined }));
      const stats = hospitalityStats({ rooms: input.spaces, stays, from, to: today });
      const inquiries = recordsOf(input, "inquiry");
      const dirty = input.spaces.filter((space) => space.attributes.housekeepingStatus === "dirty").length;
      kpis.push(
        kpi("occupancy30", "Taux d'occupation (30 jours)", "Occupancy (30 days)", stats.occupancyPct, "pct"),
        kpi("adr", "Tarif moyen par chambre vendue (ADR)", "Average daily rate (ADR)", stats.adrCents, "cents"),
        kpi("revpar", "Revenu par chambre disponible (RevPAR)", "Revenue per available room (RevPAR)", stats.revparCents, "cents"),
        kpi("averageStay", "Durée moyenne de séjour", "Average length of stay", stats.averageLengthOfStayNights, "nights"),
        kpi("bookingConversion", "Conversion des demandes", "Booking conversion", inquiries.length > 0 ? (inquiries.filter((record) => record.status === "converted").length / inquiries.length) * 100 : 0, "pct"),
        kpi("cancellationRate", "Taux d'annulation", "Cancellation rate", stats.cancellationRatePct, "pct"),
        kpi("dirtyRooms", "Chambres à nettoyer", "Rooms to clean", dirty, "count"),
        kpi("revenueByChannel", "Revenus par canal (30 jours)", "Revenue by channel (30 days)", sum(Object.values(stats.revenueByChannelCents)), "cents", Object.entries(stats.revenueByChannelCents).map(([key, value]) => ({ key, value }))),
      );
      break;
    }
    default:
      break;
  }

  return { sector, name: SECTOR_NAMES[sector], asOf: today.toISOString().slice(0, 10), counts: { properties: input.properties.length, spaces: input.spaces.length, agreements: input.agreements.length }, occupancy, receivables: money, kpis, alerts };
}
