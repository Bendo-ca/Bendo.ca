import assert from "node:assert/strict";
import test from "node:test";
import {
  buildScenarioAssumptions,
  calculateValuation,
  type ValuationInput,
} from "@/lib/finance/property-valuation";

function fixture(overrides: Partial<ValuationInput> = {}): ValuationInput {
  return {
    propertyId: "property-1",
    propertyName: "Fixture Property",
    currency: "CAD",
    valuationDate: "2026-09-30T00:00:00.000Z",
    currentAnnualRent: 100000,
    currentOtherIncome: 0,
    currentOperatingExpenses: 60000,
    currentVacancyCreditLoss: 0,
    assumptions: buildScenarioAssumptions({
      rentGrowthRate: 0,
      otherIncomeGrowthRate: 0,
      vacancyCreditLossRate: 0,
      expenseGrowthRate: 0,
      discountRate: 0.1,
      exitCapRate: 0.075,
      sellingCostRate: 0,
      fixedSellingCosts: 0,
      capitalExpenditures: Array.from({ length: 11 }, () => 0),
    }),
    ...overrides,
  };
}

test("discounting fixture includes final-year cash flow and sale proceeds once", () => {
  const input = fixture({
    currentAnnualRent: 40000,
    currentOperatingExpenses: 0,
    assumptions: {
      conservative: fixture().assumptions.base,
      optimistic: fixture().assumptions.base,
      base: {
        ...fixture().assumptions.base,
        rentGrowthRate: 0.05,
        exitCapRate: 0.075,
      },
    },
  });
  const result = calculateValuation(input);
  const twoYearPv =
    result.scenarios.base.projections[0].cashFlow / 1.1 +
    result.scenarios.base.projections[1].cashFlow / 1.1 ** 2 +
    600000 / 1.1 ** 2;

  assert.ok(Math.abs(result.scenarios.base.projections[0].cashFlow - 42000) < 0.000001);
  assert.ok(Math.abs(result.scenarios.base.projections[1].cashFlow - 44100) < 0.000001);
  assert.ok(Math.abs(twoYearPv - 566942.1487603306) > 1);

  const directFixturePv = 40000 / 1.1 + 42000 / 1.1 ** 2 + 600000 / 1.1 ** 2;
  assert.ok(Math.abs(directFixturePv - 566942.1487603306) < 0.000001);
});

test("terminal value uses next-year NOI for generated horizons", () => {
  const input = fixture({
    currentAnnualRent: 45000,
    currentOperatingExpenses: 0,
    assumptions: {
      conservative: fixture().assumptions.base,
      optimistic: fixture().assumptions.base,
      base: {
        ...fixture().assumptions.base,
        rentGrowthRate: 0,
        exitCapRate: 0.075,
      },
    },
  });
  const result = calculateValuation(input);
  const year3 = result.scenarios.base.projections[2].noi;
  assert.equal(year3, 45000);
  assert.equal(result.scenarios.base.horizons.find((horizon) => horizon.horizon === 3)?.grossTerminalValue, 600000);
});

test("monthly lease timing fixture aggregates Jan-Jun, vacant July, Aug-Dec rent", () => {
  const input = fixture({
    valuationDate: "2026-01-01T00:00:00.000Z",
    currentAnnualRent: 0,
    currentOperatingExpenses: 0,
    assumptions: {
      conservative: fixture().assumptions.base,
      optimistic: fixture().assumptions.base,
      base: { ...fixture().assumptions.base, vacancyCreditLossRate: 0 },
    },
    unitForecasts: [
      {
        unitId: "unit-1",
        unitLabel: "Unit 1",
        renewalProbability: 1,
        downtimeMonths: 0,
        renewalMonthlyRent: 0,
        replacementMonthlyRent: 0,
        turnoverCost: 0,
        leaseAmounts: [
          { startDate: "2026-01-01", endDate: "2026-06-30", monthlyRent: 1500 },
          { startDate: "2026-08-01", endDate: "2026-12-31", monthlyRent: 1600 },
        ],
      },
    ],
  });
  const result = calculateValuation(input);
  assert.equal(result.scenarios.base.projections[0].potentialRent, 17000);
  assert.equal(result.scenarios.base.projections[0].noi, 17000);
});

test("capital expenditures reduce cash flow in their own year but not NOI", () => {
  const input = fixture({
    assumptions: {
      conservative: fixture().assumptions.base,
      optimistic: fixture().assumptions.base,
      base: { ...fixture().assumptions.base, capitalExpenditures: [0, 10000, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    },
  });
  const result = calculateValuation(input);
  assert.ok(Math.abs(result.scenarios.base.projections[1].noi - 40000) < 0.000001);
  assert.ok(Math.abs(result.scenarios.base.projections[1].cashFlow - 30000) < 0.000001);
});

test("invalid percentages and nonpositive cap rates are rejected", () => {
  const input = fixture({
    assumptions: {
      conservative: fixture().assumptions.base,
      optimistic: fixture().assumptions.base,
      base: { ...fixture().assumptions.base, vacancyCreditLossRate: 1.1 },
    },
  });
  assert.throws(() => calculateValuation(input), /vacancy and credit loss/);

  const badCap = fixture({
    assumptions: {
      conservative: fixture().assumptions.base,
      optimistic: fixture().assumptions.base,
      base: { ...fixture().assumptions.base, exitCapRate: 0 },
    },
  });
  assert.throws(() => calculateValuation(badCap), /exit cap/);
});

test("scenario assumptions move conservative and optimistic in expected directions", () => {
  const scenarios = buildScenarioAssumptions({
    ...fixture().assumptions.base,
    vacancyCreditLossRate: 0.05,
  });
  assert.ok(scenarios.conservative.discountRate > scenarios.base.discountRate);
  assert.ok(scenarios.conservative.vacancyCreditLossRate > scenarios.base.vacancyCreditLossRate);
  assert.ok(scenarios.optimistic.discountRate < scenarios.base.discountRate);
  assert.ok(scenarios.optimistic.vacancyCreditLossRate < scenarios.base.vacancyCreditLossRate);
});
