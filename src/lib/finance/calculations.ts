import { multiplyMinor, percent } from "./money";
import type { FinancialLayerInput, FinancialLayerResult } from "./types";

const zero = 0n;

export function calculateFinancialLayers(
  input: FinancialLayerInput,
): FinancialLayerResult {
  const grossPotentialRentMinor = input.grossPotentialRentMinor ?? zero;
  const scheduledRentMinor = input.scheduledRentMinor ?? zero;
  const rentCollectedMinor = input.rentCollectedMinor ?? zero;
  const otherIncomeMinor = input.otherIncomeMinor ?? zero;
  const vacancyLossMinor = input.vacancyLossMinor ?? zero;
  const concessionsMinor = input.concessionsMinor ?? zero;
  const creditsMinor = input.creditsMinor ?? zero;
  const badDebtMinor = input.badDebtMinor ?? zero;
  const operatingExpensesMinor = input.operatingExpensesMinor ?? zero;
  const mortgagePrincipalMinor = input.mortgagePrincipalMinor ?? zero;
  const mortgageInterestMinor = input.mortgageInterestMinor ?? zero;
  const otherFinancingMinor = input.otherFinancingMinor ?? zero;
  const capitalExpendituresMinor = input.capitalExpendituresMinor ?? zero;
  const taxesMinor = input.taxesMinor ?? zero;
  const ownerContributionsMinor = input.ownerContributionsMinor ?? zero;
  const ownerDistributionsMinor = input.ownerDistributionsMinor ?? zero;

  const effectiveGrossIncomeMinor =
    scheduledRentMinor +
    otherIncomeMinor -
    vacancyLossMinor -
    concessionsMinor -
    creditsMinor -
    badDebtMinor;
  const noiMinor = effectiveGrossIncomeMinor - operatingExpensesMinor;
  const debtServiceMinor =
    mortgagePrincipalMinor + mortgageInterestMinor + otherFinancingMinor;
  const cashFlowBeforeTaxMinor =
    noiMinor - debtServiceMinor - capitalExpendituresMinor;
  const cashFlowAfterTaxMinor = cashFlowBeforeTaxMinor - taxesMinor;
  const netChangeInCashMinor =
    cashFlowAfterTaxMinor + ownerContributionsMinor - ownerDistributionsMinor;
  const endingCashMinor =
    (input.openingCashMinor ?? zero) + netChangeInCashMinor;
  const averageUnits = input.averageRentableUnits ?? 0;

  return {
    grossPotentialRentMinor,
    scheduledRentMinor,
    rentCollectedMinor,
    otherIncomeMinor,
    vacancyLossMinor,
    concessionsMinor,
    creditsMinor,
    badDebtMinor,
    effectiveGrossIncomeMinor,
    operatingExpensesMinor,
    noiMinor,
    debtServiceMinor,
    mortgagePrincipalMinor,
    mortgageInterestMinor,
    otherFinancingMinor,
    capitalExpendituresMinor,
    cashFlowBeforeTaxMinor,
    taxesMinor,
    cashFlowAfterTaxMinor,
    ownerContributionsMinor,
    ownerDistributionsMinor,
    netChangeInCashMinor,
    endingCashMinor,
    metrics: {
      noiMargin: percent(noiMinor, effectiveGrossIncomeMinor),
      dscr: debtServiceMinor === zero ? null : Number(noiMinor) / Number(debtServiceMinor),
      operatingExpenseRatio: percent(
        operatingExpensesMinor,
        effectiveGrossIncomeMinor,
      ),
      collectionRate: percent(rentCollectedMinor, scheduledRentMinor),
      economicOccupancy: percent(effectiveGrossIncomeMinor, grossPotentialRentMinor),
      physicalOccupancy:
        averageUnits > 0
          ? ((input.occupiedRentableUnits ?? 0) / averageUnits) * 100
          : null,
      cashOnCashReturn: input.totalCashInvestedMinor
        ? percent(cashFlowBeforeTaxMinor, input.totalCashInvestedMinor)
        : null,
      capRate: input.propertyValueMinor
        ? percent(noiMinor, input.propertyValueMinor)
        : null,
      breakEvenOccupancy: percent(
        operatingExpensesMinor + debtServiceMinor,
        grossPotentialRentMinor + otherIncomeMinor,
      ),
      noiPerUnitMinor:
        averageUnits > 0
          ? multiplyMinor(noiMinor, 1_000n, BigInt(Math.round(averageUnits * 1_000)))
          : null,
      cashFlowPerUnitMinor:
        averageUnits > 0
          ? multiplyMinor(
              cashFlowBeforeTaxMinor,
              1_000n,
              BigInt(Math.round(averageUnits * 1_000)),
            )
          : null,
      debtYield: input.currentLoanBalanceMinor
        ? percent(noiMinor, input.currentLoanBalanceMinor)
        : null,
      ltv:
        input.currentLoanBalanceMinor && input.propertyValueMinor
          ? percent(input.currentLoanBalanceMinor, input.propertyValueMinor)
          : null,
    },
  };
}

export function budgetVariance(
  actualMinor: bigint,
  budgetMinor: bigint,
  classification: "revenue" | "expense" | "neutral",
) {
  const amountMinor = actualMinor - budgetMinor;
  const percentage = percent(amountMinor, budgetMinor);
  const favourable =
    classification === "neutral"
      ? null
      : classification === "revenue"
        ? amountMinor >= 0n
        : amountMinor <= 0n;
  return { amountMinor, percentage, favourable };
}
