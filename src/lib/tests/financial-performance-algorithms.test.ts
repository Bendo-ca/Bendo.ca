import assert from "node:assert/strict";
import test from "node:test";
import { budgetVariance, calculateFinancialLayers } from "@/lib/finance/calculations";
import { createCsv } from "@/lib/finance/csv";
import { fromMinorUnits, multiplyMinor, toMinorUnits } from "@/lib/finance/money";
import { generateMortgageSchedule } from "@/lib/finance/mortgage-calculator";
import { financialEntrySchema } from "@/lib/finance/validation";
import { convertMinorUnits } from "@/lib/finance/exchange-rates";
import { grossPotentialRent, proratedMonthlyRent } from "@/lib/finance/rent-history";
import { nextRecurringDate } from "@/lib/finance/recurring";
import { plaidAmountToSignedMinor } from "@/lib/finance/plaid";

test("money conversion rounds half up and does not use stored floating point", () => {
  assert.equal(toMinorUnits("10.005"), 1001n);
  assert.equal(toMinorUnits("-10.005"), -1001n);
  assert.equal(fromMinorUnits(123456n), "1234.56");
  assert.equal(multiplyMinor(10_00n, 1n, 3n), 333n);
});

test("financial layers preserve NOI, financing, capital and owner distinctions", () => {
  const result = calculateFinancialLayers({
    grossPotentialRentMinor: 12_000_00n,
    scheduledRentMinor: 11_000_00n,
    rentCollectedMinor: 10_000_00n,
    otherIncomeMinor: 500_00n,
    vacancyLossMinor: 300_00n,
    concessionsMinor: 100_00n,
    badDebtMinor: 100_00n,
    operatingExpensesMinor: 4_000_00n,
    mortgageInterestMinor: 1_000_00n,
    mortgagePrincipalMinor: 1_500_00n,
    otherFinancingMinor: 100_00n,
    capitalExpendituresMinor: 600_00n,
    taxesMinor: 400_00n,
    ownerContributionsMinor: 2_000_00n,
    ownerDistributionsMinor: 500_00n,
    averageRentableUnits: 10,
    occupiedRentableUnits: 9,
  });
  assert.equal(result.effectiveGrossIncomeMinor, 11_000_00n);
  assert.equal(result.noiMinor, 7_000_00n);
  assert.equal(result.debtServiceMinor, 2_600_00n);
  assert.equal(result.cashFlowBeforeTaxMinor, 3_800_00n);
  assert.equal(result.cashFlowAfterTaxMinor, 3_400_00n);
  assert.equal(result.netChangeInCashMinor, 4_900_00n);
  assert.equal(result.metrics.noiMargin, 63.6363);
  assert.equal(result.metrics.dscr?.toFixed(4), "2.6923");
  assert.equal(result.metrics.collectionRate, 90.909);
  assert.equal(result.metrics.physicalOccupancy, 90);
  assert.equal(result.metrics.noiPerUnitMinor, 700_00n);
});

test("zero denominators return not applicable instead of infinity", () => {
  const result = calculateFinancialLayers({});
  assert.equal(result.metrics.noiMargin, null);
  assert.equal(result.metrics.dscr, null);
  assert.equal(result.metrics.collectionRate, null);
  assert.equal(result.metrics.noiPerUnitMinor, null);
});

test("negative NOI remains negative through the cash-flow layers", () => {
  const result = calculateFinancialLayers({
    scheduledRentMinor: 1_000_00n,
    operatingExpensesMinor: 1_500_00n,
    mortgageInterestMinor: 100_00n,
  });
  assert.equal(result.noiMinor, -500_00n);
  assert.equal(result.cashFlowBeforeTaxMinor, -600_00n);
});

test("budget variance knows revenue and expense favourability", () => {
  assert.deepEqual(budgetVariance(120_00n, 100_00n, "revenue"), {
    amountMinor: 20_00n,
    percentage: 20,
    favourable: true,
  });
  assert.equal(budgetVariance(120_00n, 100_00n, "expense").favourable, false);
  assert.equal(budgetVariance(80_00n, 100_00n, "expense").favourable, true);
  assert.equal(budgetVariance(80_00n, 0n, "expense").percentage, null);
});

test("Canadian mortgage schedule separates principal and interest and reconciles", () => {
  const schedule = generateMortgageSchedule({
    principalMinor: 500_000_00n,
    annualRateBasisPoints: 500,
    amortizationPayments: 300,
    paymentFrequency: "monthly",
    compoundingConvention: "semi_annual_not_in_advance",
    firstPaymentDate: new Date("2026-01-01T00:00:00.000Z"),
  });
  assert.equal(schedule.length, 300);
  assert.equal(schedule[0].paymentMinor, schedule[0].principalMinor + schedule[0].interestMinor);
  assert.ok(schedule[0].interestMinor > schedule.at(-1)!.interestMinor);
  assert.equal(schedule.at(-1)!.closingBalanceMinor, 0n);
});

test("explicit zero-rate mortgage amortizes without interest", () => {
  const schedule = generateMortgageSchedule({
    principalMinor: 1_200_00n,
    annualRateBasisPoints: 0,
    amortizationPayments: 12,
    paymentFrequency: "monthly",
    compoundingConvention: "monthly",
    firstPaymentDate: new Date("2026-01-01T00:00:00.000Z"),
  });
  assert.ok(schedule.every((line) => line.interestMinor === 0n));
  assert.equal(schedule.at(-1)!.closingBalanceMinor, 0n);
});

test("accountant CSV neutralizes spreadsheet formulas", () => {
  const csv = createCsv(["Description"], [["=HYPERLINK(\"bad\")"], ["+SUM(1,1)"], ["normal"]]);
  assert.match(csv, /"'=HYPERLINK/);
  assert.match(csv, /"'\+SUM/);
  assert.match(csv, /"normal"/);
});

test("security deposits cannot be submitted as ordinary income", () => {
  const result = financialEntrySchema.safeParse({
    propertyId: "507f1f77bcf86cd799439011",
    categoryId: "507f1f77bcf86cd799439012",
    classification: "security_deposit_liability",
    transactionType: "income",
    description: "Deposit",
    transactionDate: "2026-01-01",
    amountBeforeTax: "1000.00",
    tax: "0",
    total: "1000.00",
    amountPaid: "1000.00",
    currency: "CAD",
    basis: "cash",
    valueKind: "actual",
    source: "manual",
  });
  assert.equal(result.success, false);
});

test("rental revenue requires the source lease and tenant", () => {
  const result = financialEntrySchema.safeParse({
    propertyId: "507f1f77bcf86cd799439011",
    categoryId: "507f1f77bcf86cd799439012",
    classification: "rental_revenue",
    transactionType: "income",
    description: "Rent",
    transactionDate: "2026-01-01",
    amountBeforeTax: "1200.00",
    tax: "0",
    total: "1200.00",
    amountPaid: "0",
    currency: "CAD",
    basis: "accrual",
  });
  assert.equal(result.success, false);
});

test("historical rent periods handle changes and partial months", () => {
  const total = grossPotentialRent([
    { unitId: "one", effectiveFrom: new Date("2026-01-01Z"), effectiveTo: new Date("2026-01-15Z"), monthlyRentMinor: 100_000, rentable: true },
    { unitId: "one", effectiveFrom: new Date("2026-01-16Z"), monthlyRentMinor: 120_000, rentable: true },
    { unitId: "offline", effectiveFrom: new Date("2026-01-01Z"), monthlyRentMinor: 500_000, rentable: false },
  ], new Date("2026-01-01Z"), new Date("2026-01-31Z"));
  assert.equal(total, proratedMonthlyRent(100_000, new Date("2026-01-01Z"), new Date("2026-01-15Z")) + proratedMonthlyRent(120_000, new Date("2026-01-16Z"), new Date("2026-01-31Z")));
});

test("exchange conversion and recurring dates round deterministically", () => {
  assert.equal(convertMinorUnits(10_00, 1_345_678), 1346);
  assert.equal(nextRecurringDate(new Date("2026-01-31Z"), "monthly").toISOString().slice(0, 10), "2026-02-28");
  assert.equal(nextRecurringDate(new Date("2026-02-01Z"), "biweekly").toISOString().slice(0, 10), "2026-02-15");
});

test("Plaid outflows and inflows use Bendo's signed cash convention", () => {
  assert.equal(plaidAmountToSignedMinor(42.19), -4219);
  assert.equal(plaidAmountToSignedMinor(-1200), 120000);
});
