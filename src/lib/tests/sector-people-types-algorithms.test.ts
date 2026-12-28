import assert from "node:assert/strict";
import test from "node:test";
import { assignMoveSlots, guarantorCompletionPct, preLeasingPct, revenuePerBedCents, roommateCompatibility, suggestRoommatePairs, type RoommateProfile } from "@/lib/sectors/calc/student";
import { averageLengthOfStayDays, revenuePerResidentCents, staffingRequirement, upcomingAdmissions } from "@/lib/sectors/calc/senior";
import {
  accommodationTaxCents,
  availableRooms,
  cancellationFeeCents,
  folioTotals,
  hospitalityStats,
  nightsInWindow,
  nightsToPost,
  type Stay,
} from "@/lib/sectors/calc/hospitality";

const d = (value: string) => new Date(`${value}T00:00:00.000Z`);
const profile = (id: string, overrides: Partial<RoommateProfile> = {}): RoommateProfile => ({ id, sleep: "early", cleanliness: 4, smoking: false, guests: "sometimes", study: "quiet", ...overrides });

test("étudiant : le score de compatibilité va de 0 à 100 et certains critères sont éliminatoires", () => {
  assert.equal(roommateCompatibility(profile("a"), profile("b")), 100);
  assert.equal(roommateCompatibility(profile("a"), profile("b", { smoking: true })), 0);
  assert.equal(roommateCompatibility(profile("a", { gender: "f", genderPreference: "same" }), profile("b", { gender: "m" })), 0);
  assert.equal(roommateCompatibility(profile("a", { gender: "f", genderPreference: "same" }), profile("b", { gender: "f" })), 100);
  assert.equal(roommateCompatibility(profile("a", { sleep: "early", cleanliness: 5, guests: "rarely", study: "quiet" }), profile("b", { sleep: "late", cleanliness: 1, guests: "often", study: "social" })), 0);
  assert.equal(roommateCompatibility(profile("a", { sleep: "flexible" }), profile("b")), 90);
});

test("étudiant : le jumelage est stable, sans doublon, et laisse les cas sans score seuls", () => {
  const result = suggestRoommatePairs([
    profile("p1"), profile("p2"),
    profile("p3", { sleep: "late", cleanliness: 2, study: "social", guests: "often" }),
    profile("p4", { sleep: "late", cleanliness: 2, study: "social", guests: "often" }),
    profile("p5", { smoking: true }),
  ]);
  assert.deepEqual(result.pairs.map((pair) => [pair.a, pair.b, pair.score]), [["p1", "p2", 100], ["p3", "p4", 100]]);
  assert.deepEqual(result.unpaired, ["p5"]);
});

test("étudiant : créneaux d'emménagement, préinscription, cautions", () => {
  const result = assignMoveSlots(["s1", "s2", "s3", "s4", "s5"], [{ id: "am", capacity: 2 }, { id: "pm", capacity: 2 }]);
  assert.deepEqual(result.assignments.map((a) => `${a.studentId}:${a.slotId}`), ["s1:am", "s2:am", "s3:pm", "s4:pm"]);
  assert.deepEqual(result.unassigned, ["s5"]);
  assert.equal(preLeasingPct(90, 120), 75);
  assert.equal(preLeasingPct(5, 0), 0);
  assert.equal(guarantorCompletionPct(30, 40), 75);
  assert.equal(revenuePerBedCents(900_000, 3), 300_000);
});

test("aînés : durée moyenne de séjour, revenu par résident, personnel minimal, admissions à venir", () => {
  const stays = [
    { startDate: d("2026-01-01"), endDate: d("2026-01-31") },
    { startDate: d("2026-03-01"), endDate: null },
    { startDate: d("2027-01-01"), endDate: null },
  ];
  assert.equal(averageLengthOfStayDays(stays, d("2026-03-31")), 30);
  assert.equal(revenuePerResidentCents(1_000_000, 4), 250_000);
  assert.equal(staffingRequirement(25, 10), 3);
  assert.equal(staffingRequirement(25, undefined), 0);
  assert.equal(staffingRequirement(0, 10), 0);
  const upcoming = upcomingAdmissions(
    [
      { status: "pending", startDate: d("2026-04-20") },
      { status: "pending", startDate: d("2026-04-05") },
      { status: "pending", startDate: d("2026-06-01") },
      { status: "active", startDate: d("2026-04-10") },
    ],
    "pending", d("2026-04-01"), 30,
  );
  assert.deepEqual(upcoming.map((row) => row.startDate.toISOString().slice(0, 10)), ["2026-04-05", "2026-04-20"]);
});

const stay = (overrides: Partial<Stay>): Stay => ({ id: "s", spaceId: "r1", status: "checked_out", startDate: d("2026-06-01"), endDate: d("2026-06-06"), rateCents: 20_000, channel: "direct", ...overrides });

test("hôtellerie : les nuits comptées sont celles de la fenêtre, sans la nuit de départ", () => {
  const s = stay({ startDate: d("2026-06-10"), endDate: d("2026-06-15") });
  assert.equal(nightsInWindow(s, d("2026-06-12"), d("2026-06-20")), 3);
  assert.equal(nightsInWindow(s, d("2026-06-15"), d("2026-06-20")), 0);
  assert.equal(nightsInWindow(s, d("2026-06-01"), d("2026-06-30")), 5);
});

test("hôtellerie : taux d'occupation, ADR, RevPAR, annulations et revenus par canal", () => {
  const stats = hospitalityStats({
    rooms: [{ id: "r1", status: "vacant" }, { id: "r2", status: "occupied" }, { id: "r3", status: "offline" }],
    stays: [
      stay({ id: "S1" }),
      stay({ id: "S2", spaceId: "r2", status: "booked", startDate: d("2026-06-08"), endDate: d("2026-06-14"), rateCents: 30_000, channel: "expedia" }),
      stay({ id: "S3", status: "cancelled", startDate: d("2026-06-03"), endDate: d("2026-06-05"), rateCents: 10_000 }),
    ],
    from: d("2026-06-01"),
    to: d("2026-06-11"),
  });
  assert.equal(stats.availableRoomNights, 20);
  assert.equal(stats.soldRoomNights, 8);
  assert.equal(stats.roomRevenueCents, 190_000);
  assert.equal(stats.occupancyPct, 40);
  assert.equal(stats.adrCents, 23_750);
  assert.equal(stats.revparCents, 9_500);
  assert.equal(stats.cancellationRatePct, 33.33);
  assert.equal(stats.averageLengthOfStayNights, 5.5);
  assert.deepEqual(stats.revenueByChannelCents, { direct: 100_000, expedia: 90_000 });
  assert.equal(hospitalityStats({ rooms: [], stays: [], from: d("2026-06-01"), to: d("2026-06-11") }).adrCents, 0);
});

test("hôtellerie : disponibilité des chambres, taxe configurable et frais d'annulation", () => {
  const rooms = [{ id: "r1", status: "vacant" }, { id: "r2", status: "vacant" }, { id: "r3", status: "offline" }];
  const stays = [stay({ id: "S", startDate: d("2026-06-05"), endDate: d("2026-06-08"), status: "booked" })];
  assert.deepEqual(availableRooms(rooms, stays, d("2026-06-07"), d("2026-06-09")), ["r2"]);
  assert.deepEqual(availableRooms(rooms, stays, d("2026-06-08"), d("2026-06-09")), ["r1", "r2"]);
  assert.equal(accommodationTaxCents(10_000, 3.5), 350);
  assert.equal(accommodationTaxCents(10_000, undefined), 0);

  const base = { checkIn: new Date("2026-06-10T15:00:00Z"), nightlyRateCents: 20_000, nights: 3, freeCancelHoursBefore: 48, feeNights: 1 };
  assert.equal(cancellationFeeCents({ ...base, cancelledAt: new Date("2026-06-05T12:00:00Z") }), 0);
  assert.equal(cancellationFeeCents({ ...base, cancelledAt: new Date("2026-06-09T12:00:00Z") }), 20_000);
  assert.equal(cancellationFeeCents({ ...base, nights: 1, feeNights: 2, cancelledAt: new Date("2026-06-10T00:00:00Z") }), 20_000);
});

test("hôtellerie : le folio additionne les frais, déduit les ajustements et ignore les annulés", () => {
  const folio = folioTotals([
    { kind: "room", amountCents: 20_000, paidCents: 20_000, status: "paid" },
    { kind: "tax", amountCents: 700, paidCents: 0, status: "pending" },
    { kind: "food", amountCents: 5_000, paidCents: 1_000, status: "pending" },
    { kind: "adjustment", amountCents: -2_000, paidCents: 0, status: "pending" },
    { kind: "room", amountCents: 99_999, paidCents: 0, status: "void" },
  ]);
  assert.deepEqual(folio, { roomCents: 20_000, taxCents: 700, otherCents: 5_000, adjustmentsCents: -2_000, totalCents: 23_700, paidCents: 21_000, balanceCents: 2_700 });
});

test("hôtellerie : l'audit de nuit n'impute que les nuits manquantes jusqu'à la date d'audit", () => {
  const nights = nightsToPost({ startDate: d("2026-06-01"), endDate: d("2026-06-05") }, new Set(["2026-06-01", "2026-06-02"]), d("2026-06-03"));
  assert.deepEqual(nights.map((night) => night.toISOString().slice(0, 10)), ["2026-06-03"]);
  assert.equal(nightsToPost({ startDate: d("2026-06-01"), endDate: d("2026-06-03") }, new Set(), d("2026-06-30")).length, 2);
});
