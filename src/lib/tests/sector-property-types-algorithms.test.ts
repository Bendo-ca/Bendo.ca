import assert from "node:assert/strict";
import test from "node:test";
import {
  allocateByShare,
  budgetVariance,
  monthlyFeeSchedule,
  requiredAnnualContributionCents,
  reserveProjection,
  tallyBallots,
  validateShares,
} from "@/lib/sectors/calc/condominiums";
import {
  DEFAULT_DELINQUENCY_POLICY,
  daysLate,
  delinquencyRatePct,
  delinquencyStage,
  revenuePerAvailableSqftYearCents,
  suggestListRateCents,
} from "@/lib/sectors/calc/self-storage";
import {
  bookingConflicts,
  dockUtilizationPct,
  energyIntensityKwhPerSqftYear,
  operatingExpenseRecoveryPct,
  replacementForecast,
  serviceStatus,
} from "@/lib/sectors/calc/industrial";

const d = (value: string) => new Date(`${value}T00:00:00.000Z`);
const at = (value: string) => new Date(`${value}:00.000Z`);

test("copropriété : les quotes-parts doivent totaliser 100 %", () => {
  assert.equal(validateShares([{ id: "a", sharePercent: 50 }, { id: "b", sharePercent: 30 }, { id: "c", sharePercent: 20 }]).ok, true);
  assert.equal(validateShares([{ id: "a", sharePercent: 33.333 }, { id: "b", sharePercent: 33.333 }, { id: "c", sharePercent: 33.333 }]).ok, true);
  const short = validateShares([{ id: "a", sharePercent: 60 }, { id: "b", sharePercent: 30 }]);
  assert.equal(short.ok, false);
  assert.equal(short.differencePercent, 10);
  assert.equal(validateShares([]).ok, false);
});

test("copropriété : la répartition ne perd ni ne crée jamais un cent", () => {
  const units = [{ id: "a", sharePercent: 33.333 }, { id: "b", sharePercent: 33.333 }, { id: "c", sharePercent: 33.334 }];
  const result = allocateByShare(10_000, units);
  assert.deepEqual([result.get("a"), result.get("b"), result.get("c")], [3333, 3333, 3334]);
  const equal = allocateByShare(100, [{ id: "a", sharePercent: 1 }, { id: "b", sharePercent: 1 }, { id: "c", sharePercent: 1 }]);
  assert.deepEqual([equal.get("a"), equal.get("b"), equal.get("c")], [34, 33, 33]);
  for (const total of [1, 7, 99_999, 1_234_567, 10_000_001]) {
    const shares = [{ id: "u1", sharePercent: 12.5 }, { id: "u2", sharePercent: 7.25 }, { id: "u3", sharePercent: 30.125 }, { id: "u4", sharePercent: 50.125 }];
    assert.equal([...allocateByShare(total, shares).values()].reduce((a, b) => a + b, 0), total);
  }
  assert.equal(allocateByShare(100, []).size, 0);
});

test("copropriété : douze versements mensuels qui retombent exactement sur le budget annuel", () => {
  const units = [{ id: "a", sharePercent: 50 }, { id: "b", sharePercent: 30 }, { id: "c", sharePercent: 20 }];
  const exact = monthlyFeeSchedule({ operatingBudgetCents: 1_000_000, reserveContributionCents: 200_000, units });
  assert.deepEqual(exact.monthlyByUnit.get("a"), Array(12).fill(50_000));
  assert.equal(exact.annualByUnit.get("b"), 360_000);
  const odd = monthlyFeeSchedule({ operatingBudgetCents: 1_000_001, reserveContributionCents: 0, units });
  let sum = 0;
  for (const months of odd.monthlyByUnit.values()) sum += months.reduce((a, b) => a + b, 0);
  assert.equal(sum, 1_000_001);
});

test("copropriété : projection et cotisation minimale du fonds de prévoyance", () => {
  const rows = reserveProjection({ startYear: 2026, balanceCents: 100_000, annualContributionCents: 50_000, expendituresByYear: { 2027: 300_000 }, years: 3 });
  assert.deepEqual(rows.map((row) => row.endBalanceCents), [150_000, -100_000, -50_000]);
  assert.deepEqual(rows.map((row) => row.shortfall), [false, true, true]);
  const required = requiredAnnualContributionCents({ startYear: 2026, balanceCents: 100_000, expendituresByYear: { 2027: 300_000 }, years: 3 });
  assert.equal(required, 100_000);
  assert.equal(requiredAnnualContributionCents({ startYear: 2026, balanceCents: 1_000_000, expendituresByYear: { 2027: 300_000 }, years: 3 }), 0);
});

test("copropriété : écart budgétaire et dépouillement pondéré", () => {
  const variance = budgetVariance({ a: 100_000, b: 50_000 }, { a: 120_000, c: 5_000 });
  assert.deepEqual(variance.map((row) => [row.category, row.varianceCents, row.variancePct]), [["a", 20_000, 20], ["b", -50_000, -100], ["c", 5_000, 0]]);

  const units = [{ id: "a", sharePercent: 50 }, { id: "b", sharePercent: 30 }, { id: "c", sharePercent: 20 }];
  const carried = tallyBallots({
    units,
    ballots: [{ unitId: "a", choice: "for" }, { unitId: "b", choice: "against" }, { unitId: "c", choice: "abstain" }, { unitId: "a", choice: "against" }, { unitId: "zzz", choice: "for" }],
    quorumPercent: 60,
  });
  assert.equal(carried.result, "carried");
  assert.equal(carried.forPct, 62.5);
  assert.equal(carried.representedPct, 100);
  assert.equal(tallyBallots({ units, ballots: [{ unitId: "c", choice: "for" }], quorumPercent: 50 }).result, "no_quorum");
  assert.equal(tallyBallots({ units, ballots: [{ unitId: "a", choice: "for" }, { unitId: "b", choice: "against" }, { unitId: "c", choice: "against" }] }).result, "defeated");
  assert.equal(tallyBallots({ units, ballots: [{ unitId: "a", choice: "for" }, { unitId: "b", choice: "against" }, { unitId: "c", choice: "against" }], requiredPercent: 40 }).result, "carried");
});

test("entreposage : prix proposés selon l'occupation, bornés et arrondis au dollar", () => {
  assert.equal(suggestListRateCents({ currentRateCents: 10_000, categoryOccupancyPct: 96 }), 11_000);
  assert.equal(suggestListRateCents({ currentRateCents: 10_000, categoryOccupancyPct: 85 }), 10_000);
  assert.equal(suggestListRateCents({ currentRateCents: 10_000, categoryOccupancyPct: 50 }), 9_200);
  assert.equal(suggestListRateCents({ currentRateCents: 12_345, categoryOccupancyPct: 91 }), 13_000);
  assert.equal(suggestListRateCents({ currentRateCents: 10_000, categoryOccupancyPct: 50, floorCents: 9_500 }), 9_500);
  assert.equal(suggestListRateCents({ currentRateCents: 10_000, categoryOccupancyPct: 99, ceilingCents: 10_500 }), 10_500);
});

test("entreposage : étapes de retard de paiement et indicateurs", () => {
  const stages = [0, 1, 5, 6, 14, 15, 44, 45].map((days) => delinquencyStage(days));
  assert.deepEqual(stages, ["current", "reminder", "reminder", "late_fee", "late_fee", "access_suspended", "access_suspended", "lien_notice"]);
  assert.equal(delinquencyStage(10, { ...DEFAULT_DELINQUENCY_POLICY, lateFeeDay: 11 }), "reminder");
  assert.equal(daysLate(d("2026-05-01"), d("2026-05-11")), 10);
  assert.equal(daysLate(d("2026-05-01"), d("2026-04-20")), 0);
  assert.equal(revenuePerAvailableSqftYearCents(3_000_000, 10_000, 3), 1200);
  assert.equal(revenuePerAvailableSqftYearCents(3_000_000, 0, 3), 0);
  assert.equal(delinquencyRatePct(20, 3), 15);
  assert.equal(delinquencyRatePct(0, 3), 0);
});

test("industriel : conflits de quais et taux d'utilisation", () => {
  const existing = [{ id: "b1", resourceId: "D1", start: at("2026-06-01T08:00"), end: at("2026-06-01T10:00") }];
  assert.equal(bookingConflicts(existing, { resourceId: "D1", start: at("2026-06-01T09:00"), end: at("2026-06-01T11:00") }).length, 1);
  assert.equal(bookingConflicts(existing, { resourceId: "D1", start: at("2026-06-01T10:00"), end: at("2026-06-01T12:00") }).length, 0);
  assert.equal(bookingConflicts(existing, { resourceId: "D2", start: at("2026-06-01T09:00"), end: at("2026-06-01T11:00") }).length, 0);
  assert.equal(bookingConflicts(existing, { id: "b1", resourceId: "D1", start: at("2026-06-01T09:00"), end: at("2026-06-01T11:00") }).length, 0);

  const bookings = [
    { resourceId: "D1", start: at("2026-06-01T08:00"), end: at("2026-06-01T12:00") },
    { resourceId: "D2", start: at("2026-06-01T08:00"), end: at("2026-06-01T14:00") },
    { resourceId: "D2", start: at("2026-06-02T09:00"), end: at("2026-06-02T12:00") }, // hors fenêtre
  ];
  assert.equal(dockUtilizationPct(bookings, 2, d("2026-06-01"), d("2026-06-02"), 10), 50);
  assert.equal(dockUtilizationPct(bookings, 0, d("2026-06-01"), d("2026-06-02"), 10), 0);
});

test("industriel : entretien, énergie, remplacement et récupération des charges", () => {
  assert.equal(serviceStatus(d("2026-01-01"), 90, d("2026-03-25")), "due_soon");
  assert.equal(serviceStatus(d("2026-01-01"), 90, d("2026-02-01")), "ok");
  assert.equal(serviceStatus(d("2026-01-01"), 90, d("2026-04-02")), "overdue");
  assert.equal(energyIntensityKwhPerSqftYear(30_000, 10_000, 30), 36.5);
  assert.equal(energyIntensityKwhPerSqftYear(30_000, 0, 30), 0);
  const forecast = replacementForecast(d("2016-01-01"), 15, d("2026-01-01"));
  assert.deepEqual([forecast.ageYears, forecast.remainingYears, forecast.replacementYear, forecast.pastLifespan], [10, 5, 2031, false]);
  assert.equal(replacementForecast(d("2000-01-01"), 15, d("2026-01-01")).pastLifespan, true);
  assert.equal(operatingExpenseRecoveryPct(70_000, 100_000), 70);
  assert.equal(operatingExpenseRecoveryPct(70_000, 0), 0);
});
