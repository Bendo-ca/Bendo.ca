import assert from "node:assert/strict";
import test from "node:test";
import { computeDashboard, type DashboardInput } from "@/lib/sectors/dashboard";
import { getSectorProfile } from "@/lib/sectors/profiles";

const d = (value: string) => new Date(`${value}T00:00:00.000Z`);

function base(sector: string, overrides: Partial<DashboardInput> = {}): DashboardInput {
  return { profile: getSectorProfile(sector)!, asOf: d("2026-06-01"), properties: [], spaces: [], agreements: [], charges: [], parties: [], records: [], ...overrides };
}
const value = (result: ReturnType<typeof computeDashboard>, id: string) => result.kpis.find((kpi) => kpi.id === id)?.value;

test("commercial : revenu au pied carré, durée résiduelle, revenu net, taux de capitalisation et récupération des charges", () => {
  const result = computeDashboard(
    base("commercial", {
      properties: [{ id: "p1", name: "Tour A", attributes: { rentableAreaSqft: 10_000, valueCents: 100_000_000 } }],
      spaces: [
        { id: "s1", propertyId: "p1", code: "100", spaceType: "office", areaSqft: 2000, capacity: 1, status: "occupied", listRateCents: 500_000, ratePeriod: "month", attributes: {} },
        { id: "s2", propertyId: "p1", code: "200", spaceType: "office", areaSqft: 3000, capacity: 1, status: "vacant", listRateCents: 600_000, ratePeriod: "month", attributes: {} },
      ],
      agreements: [{ id: "a1", spaceId: "s1", propertyId: "p1", status: "active", startDate: d("2025-01-01"), endDate: d("2027-01-01"), rateCents: 500_000, ratePeriod: "month", partyName: "Café X", terms: {} }],
      records: [
        { kind: "operating_expense", status: "posted", data: { category: "Entretien", amountCents: 1_000_000, expenseDate: "2026-03-01", recoverable: true } },
        { kind: "operating_expense", status: "posted", data: { category: "Taxes", amountCents: 200_000, expenseDate: "2026-02-01", recoverable: false } },
      ],
    }),
  );
  assert.equal(value(result, "occupancy"), 50);
  assert.equal(value(result, "inPlaceRevenue"), 500_000);
  assert.equal(value(result, "revenuePerSqft"), 3000);
  assert.equal(value(result, "areaOccupancy"), 40);
  assert.equal(value(result, "wale"), 0.59);
  assert.equal(value(result, "noi"), 4_800_000);
  assert.equal(value(result, "capRate"), 4.8);
  assert.equal(value(result, "assetValue"), 100_000_000);
  assert.equal(value(result, "camRecovery"), 20);
  assert.equal(value(result, "rollover"), 100);
});

test("copropriété : fonds de prévoyance, écart budgétaire et alerte sur les quotes-parts incomplètes", () => {
  const units = (shares: number[]) => shares.map((share, index) => ({ id: `u${index}`, propertyId: "p1", code: `10${index}`, spaceType: "residential_unit", areaSqft: 800, capacity: 1, status: "occupied", listRateCents: 0, ratePeriod: "month" as const, attributes: { ownershipSharePercent: share } }));
  const records: DashboardInput["records"] = [
    { kind: "reserve_transaction", status: "posted", data: { direction: "in", amountCents: 1_000_000, transactionDate: "2026-01-01" } },
    { kind: "reserve_transaction", status: "posted", data: { direction: "out", amountCents: 250_000, transactionDate: "2026-02-01" } },
    { kind: "budget_line", status: "approved", data: { year: 2026, category: "A", lineType: "expense", amountCents: 1_000_000 } },
    { kind: "operating_expense", status: "posted", data: { category: "A", amountCents: 1_200_000, expenseDate: "2026-03-01" } },
  ];
  const complete = computeDashboard(base("condominiums", { spaces: units([50, 30, 20]), records }));
  assert.equal(value(complete, "reserveBalance"), 750_000);
  assert.equal(value(complete, "budgetVariance"), 20);
  assert.equal(complete.alerts.some((alert) => alert.id === "shares_not_100"), false);
  const broken = computeDashboard(base("condominiums", { spaces: units([50, 30]), records }));
  assert.equal(broken.alerts.find((alert) => alert.id === "shares_not_100")?.count, 1);
});

test("copropriété : une étude du fonds sous-financée déclenche une alerte critique", () => {
  const result = computeDashboard(
    base("condominiums", {
      records: [
        { kind: "reserve_transaction", status: "posted", data: { direction: "in", amountCents: 100_000, transactionDate: "2026-01-01" } },
        { kind: "reserve_study_item", status: "planned", data: { year: 2027, estimatedCostCents: 300_000 } },
      ],
    }),
  );
  assert.equal(result.alerts.find((alert) => alert.id === "reserve_shortfall")?.level, "critical");
  assert.equal(value(result, "requiredContribution"), 100_000);
});

test("hôtellerie : occupation, ADR et RevPAR sur 30 jours", () => {
  const room = (id: string) => ({ id, propertyId: "p1", code: id, spaceType: "standard", capacity: 2, status: "vacant", listRateCents: 20_000, ratePeriod: "night" as const, attributes: {} as Record<string, unknown> });
  const result = computeDashboard(
    base("hospitality", {
      asOf: d("2026-06-11"),
      spaces: [room("r1"), { ...room("r2"), attributes: { housekeepingStatus: "dirty" } }],
      agreements: [
        { id: "S1", spaceId: "r1", propertyId: "p1", status: "checked_out", startDate: d("2026-06-01"), endDate: d("2026-06-06"), rateCents: 20_000, ratePeriod: "night", partyName: "A", terms: { channel: "direct" } },
        { id: "S2", spaceId: "r2", propertyId: "p1", status: "cancelled", startDate: d("2026-06-03"), endDate: d("2026-06-05"), rateCents: 30_000, ratePeriod: "night", partyName: "B", terms: {} },
      ],
      records: [{ kind: "inquiry", status: "converted", data: {} }, { kind: "inquiry", status: "new", data: {} }],
    }),
  );
  assert.equal(value(result, "occupancy30"), 8.33);
  assert.equal(value(result, "adr"), 20_000);
  assert.equal(value(result, "revpar"), 1667);
  assert.equal(value(result, "cancellationRate"), 50);
  assert.equal(value(result, "bookingConversion"), 50);
  assert.equal(value(result, "dirtyRooms"), 1);
  assert.deepEqual(result.kpis.find((kpi) => kpi.id === "revenueByChannel")?.breakdown, [{ key: "direct", value: 100_000 }]);
});

test("entreposage : taux de retard calculé sur les clients, pas sur les montants", () => {
  const spaces = ["a", "b", "c", "d"].map((id) => ({ id, propertyId: "p1", code: id, spaceType: "small", areaSqft: 50, capacity: 1, status: "occupied", listRateCents: 10_000, ratePeriod: "month" as const, attributes: {} }));
  const agreements = spaces.map((space, index) => ({ id: `g${index}`, spaceId: space.id, propertyId: "p1", partyId: `c${index}`, status: "active", startDate: d("2026-01-01"), endDate: null, rateCents: 10_000, ratePeriod: "month" as const, partyName: `C${index}`, terms: {} }));
  const result = computeDashboard(
    base("self_storage", {
      spaces, agreements,
      charges: [{ status: "pending", amountCents: 10_000, paidCents: 0, dueDate: d("2026-05-01"), kind: "rent", agreementId: "g0" }, { status: "pending", amountCents: 10_000, paidCents: 0, dueDate: d("2026-04-01"), kind: "rent", agreementId: "g0" }],
    }),
  );
  assert.equal(value(result, "delinquencyRate"), 25);
  assert.equal(value(result, "physicalOccupancy"), 100);
  assert.equal(value(result, "overdue"), 20_000);
});

test("étudiant : la préinscription compte les lits promis pour plus tard", () => {
  const beds = { id: "r1", propertyId: "p1", code: "1", spaceType: "double_room", capacity: 2, status: "vacant", listRateCents: 50_000, ratePeriod: "month" as const, attributes: {} };
  const agreement = (id: string, start: string, status = "active") => ({ id, spaceId: "r1", propertyId: "p1", status, startDate: d(start), endDate: d("2027-04-30"), rateCents: 50_000, ratePeriod: "month" as const, partyName: id, terms: { guarantorStatus: "signed" } });
  const result = computeDashboard(base("student_housing", { spaces: [beds], agreements: [agreement("future", "2026-09-01"), agreement("now", "2026-01-01")] }));
  assert.equal(value(result, "preLeasing"), 50);
  assert.equal(value(result, "bedOccupancy"), 50);
  assert.equal(value(result, "guarantorCompletion"), 100);
});

test("les secteurs sans règle particulière renvoient quand même les indicateurs communs", () => {
  const result = computeDashboard(base("industrial"));
  assert.equal(value(result, "occupancy"), 0);
  assert.equal(result.counts.spaces, 0);
  assert.ok(result.kpis.length >= 6);
});
