export const FINANCIAL_CLASSIFICATIONS = [
  "rental_revenue",
  "other_property_revenue",
  "concession_credit",
  "bad_debt",
  "operating_expense",
  "capital_expenditure",
  "mortgage_principal",
  "mortgage_interest",
  "other_financing_cost",
  "tax",
  "owner_contribution",
  "owner_distribution",
  "security_deposit_liability",
  "corporate_overhead",
  "excluded",
  "uncategorized",
] as const;

export type FinancialClassification =
  (typeof FINANCIAL_CLASSIFICATIONS)[number];

export const REPORTING_BASES = ["cash", "accrual"] as const;
export type ReportingBasis = (typeof REPORTING_BASES)[number];

export const VALUE_KINDS = [
  "actual",
  "projected",
  "estimated",
  "budgeted",
  "user_entered",
  "imported",
  "system_calculated",
] as const;
export type FinancialValueKind = (typeof VALUE_KINDS)[number];

export interface FinancialCalculationContext {
  organizationKey: string;
  propertyIds: string[];
  startDate: Date;
  endDate: Date;
  basis: ReportingBasis;
  valueKinds: FinancialValueKind[];
  currency: string;
  comparisonStartDate?: Date;
  comparisonEndDate?: Date;
  timezone: string;
  includePortfolioAccounts?: boolean;
}

export interface FinancialLayerInput {
  grossPotentialRentMinor?: bigint;
  scheduledRentMinor?: bigint;
  rentCollectedMinor?: bigint;
  otherIncomeMinor?: bigint;
  vacancyLossMinor?: bigint;
  concessionsMinor?: bigint;
  creditsMinor?: bigint;
  badDebtMinor?: bigint;
  operatingExpensesMinor?: bigint;
  mortgagePrincipalMinor?: bigint;
  mortgageInterestMinor?: bigint;
  otherFinancingMinor?: bigint;
  capitalExpendituresMinor?: bigint;
  taxesMinor?: bigint;
  ownerContributionsMinor?: bigint;
  ownerDistributionsMinor?: bigint;
  openingCashMinor?: bigint;
  averageRentableUnits?: number;
  occupiedRentableUnits?: number;
  propertyValueMinor?: bigint;
  currentLoanBalanceMinor?: bigint;
  totalCashInvestedMinor?: bigint;
}

export interface FinancialLayerResult {
  grossPotentialRentMinor: bigint;
  scheduledRentMinor: bigint;
  rentCollectedMinor: bigint;
  otherIncomeMinor: bigint;
  vacancyLossMinor: bigint;
  concessionsMinor: bigint;
  creditsMinor: bigint;
  badDebtMinor: bigint;
  effectiveGrossIncomeMinor: bigint;
  operatingExpensesMinor: bigint;
  noiMinor: bigint;
  debtServiceMinor: bigint;
  mortgagePrincipalMinor: bigint;
  mortgageInterestMinor: bigint;
  otherFinancingMinor: bigint;
  capitalExpendituresMinor: bigint;
  cashFlowBeforeTaxMinor: bigint;
  taxesMinor: bigint;
  cashFlowAfterTaxMinor: bigint;
  ownerContributionsMinor: bigint;
  ownerDistributionsMinor: bigint;
  netChangeInCashMinor: bigint;
  endingCashMinor: bigint;
  metrics: {
    noiMargin: number | null;
    dscr: number | null;
    operatingExpenseRatio: number | null;
    collectionRate: number | null;
    economicOccupancy: number | null;
    physicalOccupancy: number | null;
    cashOnCashReturn: number | null;
    capRate: number | null;
    breakEvenOccupancy: number | null;
    noiPerUnitMinor: bigint | null;
    cashFlowPerUnitMinor: bigint | null;
    debtYield: number | null;
    ltv: number | null;
  };
}

export const CLASSIFICATIONS_IN_NOI = new Set<FinancialClassification>([
  "rental_revenue",
  "other_property_revenue",
  "concession_credit",
  "bad_debt",
  "operating_expense",
]);

export const REVENUE_CLASSIFICATIONS = new Set<FinancialClassification>([
  "rental_revenue",
  "other_property_revenue",
]);

export const EXPENSE_CLASSIFICATIONS = new Set<FinancialClassification>([
  "operating_expense",
  "capital_expenditure",
  "mortgage_interest",
  "other_financing_cost",
  "tax",
  "corporate_overhead",
]);
