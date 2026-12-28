import assert from "node:assert/strict";
import test from "node:test";
import {
  agreementConflicts,
  monthlyEquivalentCents,
  occupancyStats,
  prorateMonthCents,
  receivables,
  rolloverByYear,
  splitInstallments,
  weightedAverageLeaseExpiryYears,
  averageDurationMonths,
  type AgreementLite,
  type ChargeLite,
  type SpaceLite,
} from "@/lib/sectors/calc/common";
import {
  camReconciliation,
  capRatePct,
  dcfValueCents,
  directCapitalizationValueCents,
  escalatedRentPsfCents,
  fullYearsBetween,
  monthlyBaseRentCents,
  percentageRentCents,
} from "@/lib/sectors/calc/commercial";

const d = (value: string) => new Date(`${value}T00:00:00.000Z`);
const ACTIVE = ["active"];

test("les tarifs se ramènent à un montant mensuel", () => {
  assert.equal(monthlyEquivalentCents(100_000, "month"), 100_000);
  assert.equal(monthlyEquivalentCents(1_200_000, "year"), 100_000);
  assert.equal(monthlyEquivalentCents(400_000, "semester"), 100_000);
  assert.equal(monthlyEquivalentCents(10_000, "week"), 43_333);
  assert.equal(monthlyEquivalentCents(10_000, "night"), 304_167);
});

test("les versements se répartissent sans perdre un cent", () => {
  assert.deepEqual(splitInstallments(10, 3), [4, 3, 3]);
  assert.equal(splitInstallments(100_000, 12).reduce((a, b) => a + b, 0), 100_000);
  assert.deepEqual(splitInstallments(100_000, 12).slice(0, 5), [8334, 8334, 8334, 8334, 8333]);
  assert.deepEqual(splitInstallments(5, 0), []);
  assert.deepEqual(splitInstallments(-10, 3), [-4, -3, -3]);
});

test("le premier et le dernier mois se calculent au prorata des jours réels", () => {
  const january = d("2026-01-01");
  assert.equal(prorateMonthCents(300_000, january, d("2026-01-11")), 203_226); // 21 jours sur 31
  assert.equal(prorateMonthCents(300_000, january, d("2025-06-01"), d("2026-01-16")), 145_161); // 15 jours sur 31
  assert.equal(prorateMonthCents(300_000, january, d("2025-06-01")), 300_000);
  assert.equal(prorateMonthCents(300_000, january, d("2026-02-01")), 0);
  assert.equal(prorateMonthCents(280_000, d("2026-02-01"), d("2026-02-15")), 140_000); // 14 jours sur 28
});

const spaces: SpaceLite[] = [
  { id: "s1", propertyId: "p", areaSqft: 1000, capacity: 1, status: "occupied", listRateCents: 100_000, ratePeriod: "month" },
  { id: "s2", propertyId: "p", areaSqft: 500, capacity: 1, status: "vacant", listRateCents: 80_000, ratePeriod: "month" },
  { id: "s3", propertyId: "p", areaSqft: 700, capacity: 1, status: "offline", listRateCents: 90_000, ratePeriod: "month" },
];
const agreement = (overrides: Partial<AgreementLite> = {}): AgreementLite => ({
  id: "a1", spaceId: "s1", propertyId: "p", status: "active", startDate: d("2026-01-01"), endDate: null, rateCents: 95_000, ratePeriod: "month", ...overrides,
});

test("l'occupation exclut les espaces hors service et mesure aussi l'occupation économique", () => {
  const stats = occupancyStats(spaces, [agreement()], d("2026-06-01"), { occupyingStatuses: ACTIVE, capacityIsBeds: false });
  assert.equal(stats.availableSpaces, 2);
  assert.equal(stats.occupiedSpaces, 1);
  assert.equal(stats.vacantSpaces, 1);
  assert.equal(stats.physicalOccupancyPct, 50);
  assert.equal(stats.availableAreaSqft, 1500);
  assert.equal(stats.areaOccupancyPct, 66.67);
  assert.equal(stats.potentialMonthlyCents, 180_000);
  assert.equal(stats.inPlaceMonthlyCents, 95_000);
  assert.equal(stats.economicOccupancyPct, 52.78);
});

test("une entente future, terminée ou annulée n'occupe rien", () => {
  const options = { occupyingStatuses: ACTIVE, capacityIsBeds: false };
  assert.equal(occupancyStats(spaces, [agreement({ startDate: d("2026-07-01") })], d("2026-06-01"), options).occupiedSpaces, 0);
  assert.equal(occupancyStats(spaces, [agreement({ endDate: d("2026-06-01") })], d("2026-06-01"), options).occupiedSpaces, 0);
  assert.equal(occupancyStats(spaces, [agreement({ endDate: d("2026-06-02") })], d("2026-06-01"), options).occupiedSpaces, 1);
  assert.equal(occupancyStats(spaces, [agreement({ status: "cancelled" })], d("2026-06-01"), options).occupiedSpaces, 0);
});

test("avec des lits, la capacité sert d'unité facturable", () => {
  const dorm: SpaceLite[] = [{ id: "r1", propertyId: "p", capacity: 2, status: "vacant", listRateCents: 50_000, ratePeriod: "month" }];
  const stats = occupancyStats(dorm, [agreement({ spaceId: "r1" })], d("2026-06-01"), { occupyingStatuses: ACTIVE, capacityIsBeds: true });
  assert.equal(stats.availableUnits, 2);
  assert.equal(stats.occupiedUnits, 1);
  assert.equal(stats.physicalOccupancyPct, 50);
  assert.equal(stats.potentialMonthlyCents, 100_000);
});

test("les créances séparent le solde ouvert, le retard et le taux de recouvrement", () => {
  const charge = (overrides: Partial<ChargeLite>): ChargeLite => ({ status: "pending", amountCents: 0, paidCents: 0, dueDate: d("2026-05-01"), kind: "rent", ...overrides });
  const result = receivables(
    [
      charge({ amountCents: 100_000 }),
      charge({ amountCents: 50_000, paidCents: 20_000, dueDate: d("2026-05-15") }),
      charge({ status: "paid", amountCents: 100_000, paidCents: 100_000, dueDate: d("2026-04-01") }),
      charge({ status: "void", amountCents: 999_999 }),
      charge({ amountCents: 60_000, dueDate: d("2026-07-01") }),
    ],
    d("2026-06-01"),
  );
  assert.equal(result.openCents, 190_000);
  assert.equal(result.overdueCents, 130_000);
  assert.equal(result.billedCents, 250_000);
  assert.equal(result.collectedCents, 120_000);
  assert.equal(result.collectionRatePct, 48);
});

test("la durée résiduelle moyenne est pondérée par le loyer et le renouvellement se répartit par année", () => {
  const list = [
    agreement({ id: "a", endDate: d("2027-01-01"), rateCents: 100_000 }),
    agreement({ id: "b", spaceId: "s2", endDate: d("2029-01-01"), rateCents: 300_000 }),
    agreement({ id: "c", spaceId: "s3", endDate: null, rateCents: 500_000 }),
  ];
  assert.equal(weightedAverageLeaseExpiryYears(list, d("2026-01-01"), ACTIVE), 2.5);
  const rollover = rolloverByYear(list.slice(0, 2), d("2026-01-01"), ACTIVE, 5);
  assert.equal(rollover.totalAnnualRentCents, 4_800_000);
  assert.equal(rollover.buckets[0].sharePct, 25);
  assert.equal(rollover.buckets[3].sharePct, 75);
  assert.equal(averageDurationMonths([agreement({ startDate: d("2026-01-01"), endDate: d("2026-07-01") })], d("2026-12-31")), 5.9);
});

test("on ne peut pas superposer deux ententes sur un même espace, sauf en dessous de la capacité", () => {
  const existing = [agreement({ id: "e1", endDate: d("2026-12-31") })];
  const candidate = (start: string, end?: string) => ({ spaceId: "s1", startDate: d(start), endDate: end ? d(end) : null });
  assert.equal(agreementConflicts(existing, candidate("2026-06-01"), ACTIVE).length, 1);
  assert.equal(agreementConflicts(existing, candidate("2026-12-31"), ACTIVE).length, 0);
  assert.equal(agreementConflicts(existing, { ...candidate("2026-06-01"), spaceId: "s2" }, ACTIVE).length, 0);
  assert.equal(agreementConflicts([agreement({ id: "e1", status: "cancelled" })], candidate("2026-06-01"), ACTIVE).length, 0);
  assert.equal(agreementConflicts(existing, { ...candidate("2026-06-01"), id: "e1" }, ACTIVE).length, 0);
  const two = [agreement({ id: "e1", endDate: d("2026-12-31") }), agreement({ id: "e2", endDate: d("2026-12-31") })];
  assert.equal(agreementConflicts(two, candidate("2026-06-01"), ACTIVE, 2).length > 0, true);
  assert.equal(agreementConflicts(two.slice(0, 1), candidate("2026-06-01"), ACTIVE, 2).length, 0);
});

test("commercial : indexation composée, loyer mensuel, rapprochement des charges communes", () => {
  assert.equal(fullYearsBetween(d("2024-03-15"), d("2026-03-14")), 1);
  assert.equal(fullYearsBetween(d("2024-03-15"), d("2026-03-15")), 2);
  assert.equal(fullYearsBetween(d("2024-03-15"), d("2023-01-01")), 0);
  assert.equal(escalatedRentPsfCents(3000, 3, d("2024-01-01"), d("2026-06-01")), 3183);
  assert.equal(escalatedRentPsfCents(3000, 3, d("2024-01-01"), d("2023-06-01")), 3000);
  assert.equal(monthlyBaseRentCents(2000, 3000), 500_000);

  const cam = camReconciliation({
    recoverableExpensesCents: 1_000_000,
    buildingAreaSqft: 10_000,
    tenants: [
      { agreementId: "A", areaSqft: 2000, monthsOccupied: 12, estimatesPaidCents: 150_000 },
      { agreementId: "B", areaSqft: 3000, monthsOccupied: 6, estimatesPaidCents: 100_000, capCents: 100_000 },
      { agreementId: "C", areaSqft: 1000, monthsOccupied: 12, estimatesPaidCents: 0 },
    ],
  });
  const row = (id: string) => cam.rows.find((candidate) => candidate.agreementId === id)!;
  assert.equal(row("A").owedCents, 200_000);
  assert.equal(row("A").balanceCents, 50_000);
  assert.equal(row("B").uncappedCents, 150_000);
  assert.equal(row("B").owedCents, 100_000);
  assert.equal(row("B").capped, true);
  assert.equal(row("B").balanceCents, 0);
  assert.equal(row("C").balanceCents, 100_000);
  assert.equal(cam.totalOwedCents, 400_000);
  assert.equal(cam.unrecoveredCents, 600_000);
  assert.equal(cam.recoveryRatePct, 40);
  assert.equal(camReconciliation({ recoverableExpensesCents: 100, buildingAreaSqft: 0, tenants: [{ agreementId: "x", areaSqft: 10, monthsOccupied: 12, estimatesPaidCents: 0 }] }).totalOwedCents, 0);
});

test("commercial : loyer au pourcentage et valeur de l'immeuble", () => {
  assert.equal(percentageRentCents(1_500_000, 1_000_000, 6), 30_000);
  assert.equal(percentageRentCents(900_000, 1_000_000, 6), 0);
  assert.equal(capRatePct(700_000, 10_000_000), 7);
  assert.equal(capRatePct(700_000, 0), 0);
  assert.equal(directCapitalizationValueCents(700_000, 7), 10_000_000);
  assert.equal(dcfValueCents({ cashFlowsCents: [100_000, 100_000], discountRatePercent: 10 }), 173_554);
  assert.equal(dcfValueCents({ cashFlowsCents: [100_000, 100_000], discountRatePercent: 10, terminalCapRatePercent: 5 }), 1_826_446);
});
