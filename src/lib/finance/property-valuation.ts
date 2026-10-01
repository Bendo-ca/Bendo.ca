export const VALUATION_HORIZONS = [3, 5, 7, 10] as const;
export const VALUATION_YEARS = 11;
export const VALUATION_MONTHS = 132;
export const PROPERTY_VALUATION_CALCULATION_VERSION = "property-valuation-v1";

export type ValuationScenarioName = "conservative" | "base" | "optimistic";

export interface ValuationAssumptions {
  rentGrowthRate: number;
  otherIncomeGrowthRate: number;
  vacancyCreditLossRate: number;
  expenseGrowthRate: number;
  discountRate: number;
  exitCapRate: number;
  sellingCostRate: number;
  fixedSellingCosts: number;
  capitalExpenditures: number[];
  leasingCosts?: number[];
}

export interface MonthlyLeaseAmount {
  startDate: string;
  endDate: string;
  monthlyRent: number;
  concessionMonthly?: number;
}

export interface UnitLeaseForecastInput {
  unitId: string;
  unitLabel: string;
  leaseAmounts: MonthlyLeaseAmount[];
  renewalProbability: number;
  downtimeMonths: number;
  renewalMonthlyRent: number;
  replacementMonthlyRent: number;
  turnoverCost: number;
}

export interface ValuationInput {
  propertyId: string;
  propertyName: string;
  currency: string;
  valuationDate: string;
  currentAnnualRent: number;
  currentOtherIncome: number;
  currentOperatingExpenses: number;
  currentVacancyCreditLoss: number;
  unitForecasts?: UnitLeaseForecastInput[];
  assumptions: Record<ValuationScenarioName, ValuationAssumptions>;
}

export interface AnnualProjection {
  year: number;
  potentialRent: number;
  otherIncome: number;
  vacancyCreditLoss: number;
  effectiveGrossIncome: number;
  operatingExpenses: number;
  noi: number;
  capitalExpenditures: number;
  cashFlow: number;
}

export interface MonthlyProjection {
  month: number;
  periodStart: string;
  periodEnd: string;
  scheduledRent: number;
  concessions: number;
  modeledVacancyLoss: number;
  creditLoss: number;
  otherIncome: number;
  effectiveGrossIncome: number;
  operatingExpenses: number;
  noi: number;
  capitalExpenditures: number;
  leasingCosts: number;
  cashFlow: number;
}

export interface HorizonResult {
  horizon: 3 | 5 | 7 | 10;
  estimatedValueToday: number | null;
  grossTerminalValue: number | null;
  netSaleProceeds: number | null;
  terminalNoi: number;
  terminalNoiCapitalizable: boolean;
}

export interface ScenarioResult {
  scenario: ValuationScenarioName;
  assumptions: ValuationAssumptions;
  currentNoi: number;
  monthlyProjections: MonthlyProjection[];
  projections: AnnualProjection[];
  horizons: HorizonResult[];
}

export interface ValuationResult {
  calculationVersion: string;
  convention: string;
  scenarios: Record<ValuationScenarioName, ScenarioResult>;
  sensitivity: Array<{ discountRate: number; exitCapRate: number; value: number | null }>;
}

function assertFinite(value: number, label: string) {
  if (!Number.isFinite(value)) throw new Error(`${label} must be a finite number`);
}

function validateRate(value: number, label: string, min = -0.99, max = 10) {
  assertFinite(value, label);
  if (value <= min || value > max) throw new Error(`${label} is outside the supported range`);
}

export function validateValuationInput(input: ValuationInput) {
  for (const [label, value] of [
    ["Current annual rent", input.currentAnnualRent],
    ["Current other income", input.currentOtherIncome],
    ["Current operating expenses", input.currentOperatingExpenses],
    ["Current vacancy and credit loss", input.currentVacancyCreditLoss],
  ] as const) {
    assertFinite(value, label);
    if (value < 0) throw new Error(`${label} cannot be negative`);
  }

  for (const [scenarioName, assumptions] of Object.entries(input.assumptions)) {
    validateRate(assumptions.rentGrowthRate, `${scenarioName} rent growth`);
    validateRate(assumptions.otherIncomeGrowthRate, `${scenarioName} other income growth`);
    validateRate(assumptions.expenseGrowthRate, `${scenarioName} expense growth`);
    validateRate(assumptions.discountRate, `${scenarioName} discount rate`);
    validateRate(assumptions.exitCapRate, `${scenarioName} exit cap rate`, 0, 1);
    assertFinite(assumptions.vacancyCreditLossRate, `${scenarioName} vacancy and credit loss`);
    if (assumptions.vacancyCreditLossRate < 0 || assumptions.vacancyCreditLossRate > 1) {
      throw new Error(`${scenarioName} vacancy and credit loss must be between 0% and 100%`);
    }
    assertFinite(assumptions.sellingCostRate, `${scenarioName} selling costs`);
    if (assumptions.sellingCostRate < 0 || assumptions.sellingCostRate > 1) {
      throw new Error(`${scenarioName} selling costs must be between 0% and 100%`);
    }
    assertFinite(assumptions.fixedSellingCosts, `${scenarioName} fixed selling costs`);
    if (assumptions.fixedSellingCosts < 0) throw new Error(`${scenarioName} fixed selling costs cannot be negative`);
    if (assumptions.capitalExpenditures.some((amount) => !Number.isFinite(amount) || amount < 0)) {
      throw new Error(`${scenarioName} capital expenditures must be nonnegative finite numbers`);
    }
    if (assumptions.leasingCosts?.some((amount) => !Number.isFinite(amount) || amount < 0)) {
      throw new Error(`${scenarioName} leasing costs must be nonnegative finite numbers`);
    }
  }

  for (const unit of input.unitForecasts ?? []) {
    assertFinite(unit.renewalProbability, `${unit.unitLabel} renewal probability`);
    if (unit.renewalProbability < 0 || unit.renewalProbability > 1) {
      throw new Error(`${unit.unitLabel} renewal probability must be between 0% and 100%`);
    }
    if (!Number.isInteger(unit.downtimeMonths) || unit.downtimeMonths < 0) {
      throw new Error(`${unit.unitLabel} downtime must be a nonnegative whole number of months`);
    }
    for (const [label, value] of [
      ["renewal rent", unit.renewalMonthlyRent],
      ["replacement rent", unit.replacementMonthlyRent],
      ["turnover cost", unit.turnoverCost],
    ] as const) {
      assertFinite(value, `${unit.unitLabel} ${label}`);
      if (value < 0) throw new Error(`${unit.unitLabel} ${label} cannot be negative`);
    }
  }
}

function monthStart(date: Date, offset: number) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
}

function addMonths(date: Date, months: number) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, date.getUTCDate()));
}

function daysBetween(start: Date, end: Date) {
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 86_400_000));
}

function proratedAmount(period: MonthlyLeaseAmount, start: Date, end: Date) {
  const periodStart = new Date(period.startDate);
  const periodEndExclusive = new Date(period.endDate);
  periodEndExclusive.setUTCDate(periodEndExclusive.getUTCDate() + 1);
  const overlapStart = new Date(Math.max(periodStart.getTime(), start.getTime()));
  const overlapEnd = new Date(Math.min(periodEndExclusive.getTime(), end.getTime()));
  const monthDays = daysBetween(start, end);
  const overlapDays = daysBetween(overlapStart, overlapEnd);
  if (!monthDays || !overlapDays) return { rent: 0, concession: 0 };
  const factor = overlapDays / monthDays;
  return {
    rent: period.monthlyRent * factor,
    concession: (period.concessionMonthly ?? 0) * factor,
  };
}

function projectMonthly(input: ValuationInput, assumptions: ValuationAssumptions): MonthlyProjection[] {
  const valuationDate = new Date(input.valuationDate);
  const annualOtherIncome = input.currentOtherIncome;
  const annualExpenses = input.currentOperatingExpenses;
  const units = input.unitForecasts ?? [];
  const hasUnitForecasts = units.length > 0;
  const monthly: MonthlyProjection[] = [];

  for (let index = 0; index < VALUATION_MONTHS; index += 1) {
    const start = monthStart(valuationDate, index);
    const end = monthStart(valuationDate, index + 1);
    const year = Math.floor(index / 12) + 1;
    let scheduledRent = 0;
    let concessions = 0;
    let modeledVacancyLoss = 0;
    let leasingCosts = assumptions.leasingCosts?.[index] ?? 0;

    if (hasUnitForecasts) {
      for (const unit of units) {
        const picked = unit.leaseAmounts.reduce(
          (sum, period) => {
            const amount = proratedAmount(period, start, end);
            return { rent: sum.rent + amount.rent, concession: sum.concession + amount.concession };
          },
          { rent: 0, concession: 0 },
        );
        if (picked.rent > 0 || picked.concession > 0) {
          scheduledRent += picked.rent;
          concessions += picked.concession;
          continue;
        }

        const lastLeaseEnd = unit.leaseAmounts
          .map((period) => new Date(period.endDate))
          .sort((a, b) => b.getTime() - a.getTime())[0];
        if (!lastLeaseEnd || start <= lastLeaseEnd) continue;
        const monthsAfterLease = (start.getUTCFullYear() - lastLeaseEnd.getUTCFullYear()) * 12 + start.getUTCMonth() - lastLeaseEnd.getUTCMonth();
        const inDowntime = monthsAfterLease > 0 && monthsAfterLease <= unit.downtimeMonths;
        const renewalRent = unit.renewalMonthlyRent * (1 + assumptions.rentGrowthRate) ** Math.max(0, year - 1);
        const replacementRent = unit.replacementMonthlyRent * (1 + assumptions.rentGrowthRate) ** Math.max(0, year - 1);
        const expectedRent = unit.renewalProbability * renewalRent + (1 - unit.renewalProbability) * (inDowntime ? 0 : replacementRent);
        scheduledRent += expectedRent;
        if (inDowntime) modeledVacancyLoss += (1 - unit.renewalProbability) * replacementRent;
        if (monthsAfterLease === unit.downtimeMonths + 1) leasingCosts += (1 - unit.renewalProbability) * unit.turnoverCost;
      }
    } else {
      scheduledRent = (input.currentAnnualRent / 12) * (1 + assumptions.rentGrowthRate) ** year;
    }

    const otherIncome = (annualOtherIncome / 12) * (1 + assumptions.otherIncomeGrowthRate) ** year;
    const generalVacancyLoss = hasUnitForecasts ? 0 : scheduledRent * assumptions.vacancyCreditLossRate;
    const creditLoss = hasUnitForecasts ? scheduledRent * assumptions.vacancyCreditLossRate : 0;
    const vacancyCreditLoss = concessions + modeledVacancyLoss + generalVacancyLoss + creditLoss;
    const operatingExpenses = (annualExpenses / 12) * (1 + assumptions.expenseGrowthRate) ** year;
    const noi = scheduledRent - vacancyCreditLoss + otherIncome - operatingExpenses;
    const capitalExpenditures = (assumptions.capitalExpenditures[year - 1] ?? 0) / 12;
    monthly.push({
      month: index + 1,
      periodStart: start.toISOString().slice(0, 10),
      periodEnd: addMonths(start, 1).toISOString().slice(0, 10),
      scheduledRent,
      concessions,
      modeledVacancyLoss,
      creditLoss,
      otherIncome,
      effectiveGrossIncome: scheduledRent - vacancyCreditLoss + otherIncome,
      operatingExpenses,
      noi,
      capitalExpenditures,
      leasingCosts,
      cashFlow: noi - capitalExpenditures - leasingCosts,
    });
  }
  return monthly;
}

function annualize(monthly: MonthlyProjection[]): AnnualProjection[] {
  const projections: AnnualProjection[] = [];
  for (let year = 1; year <= VALUATION_YEARS; year += 1) {
    const months = monthly.slice((year - 1) * 12, year * 12);
    const sum = (key: keyof MonthlyProjection) => months.reduce((total, month) => total + Number(month[key]), 0);
    projections.push({
      year,
      potentialRent: sum("scheduledRent"),
      otherIncome: sum("otherIncome"),
      vacancyCreditLoss: months.reduce((total, month) => total + month.concessions + month.modeledVacancyLoss + month.creditLoss, 0),
      effectiveGrossIncome: sum("effectiveGrossIncome"),
      operatingExpenses: sum("operatingExpenses"),
      noi: sum("noi"),
      capitalExpenditures: sum("capitalExpenditures"),
      cashFlow: sum("cashFlow"),
    });
  }
  return projections;
}

export function calculateValuation(input: ValuationInput): ValuationResult {
  validateValuationInput(input);

  const scenarios = Object.fromEntries(
    (Object.entries(input.assumptions) as Array<[ValuationScenarioName, ValuationAssumptions]>).map(
      ([scenario, assumptions]) => {
        const monthlyProjections = projectMonthly(input, assumptions);
        const projections = annualize(monthlyProjections);

        const horizons = VALUATION_HORIZONS.map((horizon) => {
          const terminalNoi = projections[horizon]?.noi ?? 0;
          if (terminalNoi <= 0) {
            return {
              horizon,
              estimatedValueToday: null,
              grossTerminalValue: null,
              netSaleProceeds: null,
              terminalNoi,
              terminalNoiCapitalizable: false,
            };
          }
          const grossTerminalValue = terminalNoi / assumptions.exitCapRate;
          const netSaleProceeds =
            grossTerminalValue - grossTerminalValue * assumptions.sellingCostRate - assumptions.fixedSellingCosts;
          const operatingPv = projections
            .slice(0, horizon)
            .reduce((sum, projection) => sum + projection.cashFlow / (1 + assumptions.discountRate) ** projection.year, 0);
          const salePv = netSaleProceeds / (1 + assumptions.discountRate) ** horizon;
          return {
            horizon,
            estimatedValueToday: operatingPv + salePv,
            grossTerminalValue,
            netSaleProceeds,
            terminalNoi,
            terminalNoiCapitalizable: true,
          };
        });

        return [
          scenario,
          {
            scenario,
            assumptions,
            currentNoi:
              input.currentAnnualRent - input.currentVacancyCreditLoss + input.currentOtherIncome - input.currentOperatingExpenses,
            monthlyProjections,
            projections,
            horizons,
          },
        ];
      },
    ),
  ) as Record<ValuationScenarioName, ScenarioResult>;

  const sensitivity = [-0.01, 0, 0.01].flatMap((discountDelta) =>
    [-0.005, 0, 0.005].map((capDelta) => {
      const base = input.assumptions.base;
      const adjustedResult = calculateScenario(input, {
        ...base,
        discountRate: Math.max(-0.99, base.discountRate + discountDelta),
        exitCapRate: Math.max(0.0001, base.exitCapRate + capDelta),
      }, "base");
      return {
        discountRate: Math.max(-0.99, base.discountRate + discountDelta),
        exitCapRate: Math.max(0.0001, base.exitCapRate + capDelta),
        value: adjustedResult.horizons.find((horizon) => horizon.horizon === 5)?.estimatedValueToday ?? null,
      };
    }),
  );

  return {
    calculationVersion: PROPERTY_VALUATION_CALCULATION_VERSION,
    convention: "Annual end-of-year cash flows; terminal value uses next-year NOI.",
    scenarios,
    sensitivity,
  };
}

function calculateScenario(
  input: ValuationInput,
  assumptions: ValuationAssumptions,
  scenario: ValuationScenarioName,
): ScenarioResult {
  const monthlyProjections = projectMonthly(input, assumptions);
  const projections = annualize(monthlyProjections);
  const horizons = VALUATION_HORIZONS.map((horizon) => {
    const terminalNoi = projections[horizon]?.noi ?? 0;
    if (terminalNoi <= 0) {
      return {
        horizon,
        estimatedValueToday: null,
        grossTerminalValue: null,
        netSaleProceeds: null,
        terminalNoi,
        terminalNoiCapitalizable: false,
      };
    }
    const grossTerminalValue = terminalNoi / assumptions.exitCapRate;
    const netSaleProceeds =
      grossTerminalValue - grossTerminalValue * assumptions.sellingCostRate - assumptions.fixedSellingCosts;
    const operatingPv = projections
      .slice(0, horizon)
      .reduce((sum, projection) => sum + projection.cashFlow / (1 + assumptions.discountRate) ** projection.year, 0);
    const salePv = netSaleProceeds / (1 + assumptions.discountRate) ** horizon;
    return {
      horizon,
      estimatedValueToday: operatingPv + salePv,
      grossTerminalValue,
      netSaleProceeds,
      terminalNoi,
      terminalNoiCapitalizable: true,
    };
  });

  return {
    scenario,
    assumptions,
    currentNoi:
      input.currentAnnualRent - input.currentVacancyCreditLoss + input.currentOtherIncome - input.currentOperatingExpenses,
    monthlyProjections,
    projections,
    horizons,
  };
}

export function buildScenarioAssumptions(base: ValuationAssumptions): Record<ValuationScenarioName, ValuationAssumptions> {
  return {
    conservative: {
      ...base,
      rentGrowthRate: base.rentGrowthRate - 0.01,
      otherIncomeGrowthRate: base.otherIncomeGrowthRate - 0.01,
      vacancyCreditLossRate: Math.min(1, base.vacancyCreditLossRate + 0.02),
      expenseGrowthRate: base.expenseGrowthRate + 0.01,
      discountRate: base.discountRate + 0.01,
      exitCapRate: base.exitCapRate + 0.005,
      sellingCostRate: Math.min(1, base.sellingCostRate + 0.005),
    },
    base,
    optimistic: {
      ...base,
      rentGrowthRate: base.rentGrowthRate + 0.01,
      otherIncomeGrowthRate: base.otherIncomeGrowthRate + 0.01,
      vacancyCreditLossRate: Math.max(0, base.vacancyCreditLossRate - 0.02),
      expenseGrowthRate: Math.max(-0.99, base.expenseGrowthRate - 0.005),
      discountRate: Math.max(-0.99, base.discountRate - 0.01),
      exitCapRate: Math.max(0.0001, base.exitCapRate - 0.005),
      sellingCostRate: Math.max(0, base.sellingCostRate - 0.005),
    },
  };
}
