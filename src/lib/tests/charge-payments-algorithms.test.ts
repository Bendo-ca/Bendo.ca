import assert from "node:assert/strict";
import test from "node:test";
import { chargePayments, journalEntries, planChargePayment, recordedDay, settledCents, type ChargePaymentInput } from "../sectors/charge-payments";
import { buildPayments, paymentsToCsv } from "../portfolio/payments";

const context = { today: "2026-12-31", now: new Date("2026-12-31T15:00:00Z"), userId: "u1" };
type Charge = Record<string, unknown>;
const pending = (extra: Charge = {}): Charge => ({ _id: "c1", kind: "rent", description: "Loyer", status: "pending", amountCents: 100000, paidCents: 0, ...extra });

/** Applique le plan comme le fait la base ($set, $unset, $push). */
function apply(charge: Charge, input: ChargePaymentInput): Charge {
  const plan = planChargePayment(charge, input, context);
  assert.ok(plan.ok, JSON.stringify(plan));
  const next: Charge = { ...charge, ...plan.set };
  if (plan.clearPaidAt) delete next.paidAt;
  if (plan.entries.length) next.payments = [...((charge.payments as unknown[]) ?? []), ...plan.entries];
  return next;
}
const sum = (charge: Charge) => chargePayments(charge).reduce((total, entry) => total + entry.amountCents, 0);
const code = (charge: Charge, input: ChargePaymentInput) => {
  const plan = planChargePayment(charge, input, context);
  return plan.ok ? "ok" : plan.code;
};

test("deux paiements partiels gardent chacun leur date et leur mode, puis soldent le frais", () => {
  const first = apply(pending(), { paymentCents: 40000, paymentDate: "2026-11-15", paymentMethod: "cheque" });
  assert.equal(first.status, "pending");
  assert.equal(first.paidCents, 40000);
  assert.equal(first.paidAt, undefined);
  const second = apply(first, { paymentCents: 60000, paymentDate: "2026-12-02", paymentMethod: "transfer" });
  assert.equal(second.status, "paid");
  assert.equal((second.paidAt as Date).toISOString(), "2026-12-02T00:00:00.000Z");
  assert.deepEqual(chargePayments(second).map((entry) => [entry.day, entry.amountCents, entry.method]), [["2026-11-15", 40000, "cheque"], ["2026-12-02", 60000, "transfer"]]);
});

test("les paiements refusés : trop grand, futur, nul, déjà payé, annulé", () => {
  assert.equal(code(pending({ paidCents: 90000 }), { paymentCents: 10001 }), "payment_exceeds_balance");
  assert.equal(code(pending(), { paymentCents: 100, paymentDate: "2027-01-01" }), "payment_in_future");
  assert.equal(code(pending(), { paymentCents: 0 }), "payment_invalid");
  assert.equal(code(pending({ status: "paid", paidCents: 100000 }), { paymentCents: 1 }), "nothing_to_pay");
  assert.equal(code(pending({ amountCents: -500 }), { paymentCents: 1 }), "nothing_to_pay");
  assert.equal(code(pending({ paidCents: 1 }), { status: "void" }), "refund_required");
});

test("corriger la description d'un frais payé ne touche ni sa date de paiement ni son journal", () => {
  const paid = pending({ status: "paid", paidCents: 100000, paidAt: new Date("2026-06-01T00:00:00Z") });
  assert.deepEqual(planChargePayment(paid, { status: "paid", paidCents: 100000 }, context), { ok: true, set: {}, clearPaidAt: false, entries: [] });
});

test("rouvrir un frais payé retire la date et inscrit une ligne négative : rien n'est effacé", () => {
  const paid = apply(pending(), { status: "paid" });
  const reopened = apply(paid, { status: "pending" });
  assert.equal(reopened.paidCents, 0);
  assert.equal(reopened.paidAt, undefined);
  assert.deepEqual(chargePayments(reopened).map((entry) => entry.amountCents), [100000, -100000]);
});

test("un frais payé avant le journal : ligne déduite, puis ligne d'ouverture à la première écriture", () => {
  const old = pending({ paidCents: 30000 });
  assert.deepEqual(chargePayments(old), [{ amountCents: 30000, day: null, method: null, source: "opening" }]);
  const next = apply(old, { paymentCents: 20000 });
  assert.deepEqual(chargePayments(next).map((entry) => [entry.source, entry.amountCents, entry.day]), [["opening", 30000, null], ["manual", 20000, "2026-12-31"]]);
});

test("un remboursement réglé sort de l'argent ; un ajustement n'est pas un paiement", () => {
  assert.equal(sum(apply(pending({ kind: "refund", amountCents: -2500 }), { status: "paid" })), -2500);
  assert.equal(sum(apply(pending({ kind: "adjustment", amountCents: -2500 }), { status: "paid" })), 0);
});

test("invariant : après des suites d'opérations au hasard, le journal égale toujours le solde", () => {
  let seed = 7;
  const random = (max: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % max;
  for (let run = 0; run < 300; run += 1) {
    let charge = pending({ amountCents: 1 + random(5000), ...(random(2) ? { paidCents: 0 } : {}) });
    for (let step = 0; step < 8; step += 1) {
      const input: ChargePaymentInput = [{ paymentCents: random(3000) }, { paidCents: random(6000) }, { status: "paid" as const }, { status: "pending" as const }, { status: "void" as const }][random(5)];
      if (charge.status === "void" || !planChargePayment(charge, input, context).ok) continue;
      charge = apply(charge, input);
      assert.equal(sum(charge), settledCents(charge));
      assert.ok(Number(charge.paidCents) >= 0 && Number(charge.paidCents) <= Number(charge.amountCents));
    }
  }
});

test("le jour d'un instant est celui du Québec ; une date sans heure ne recule pas d'un jour", () => {
  assert.equal(recordedDay(new Date("2026-12-01T03:00:00Z")), "2026-11-30");
  assert.equal(recordedDay(new Date("2026-12-01T00:00:00Z")), "2026-12-01");
  assert.equal(recordedDay("n'importe quoi"), null);
});

test("le paiement du portail est inscrit une fois, pour le solde seulement", () => {
  const charge = pending({ paidCents: 25000, payments: [{ amountCents: 25000, paidOn: new Date("2026-12-01T00:00:00Z"), source: "manual" }] });
  const entries = journalEntries(charge, { ...charge, status: "paid", paidCents: 100000 }, { day: "2026-12-31", now: context.now, userId: "t1", source: "portal" });
  assert.deepEqual(entries.map((entry) => [entry.amountCents, entry.source]), [[75000, "portal"]]);
});

test("rapport des encaissements : bornes de la période, sans date à part, totaux et CSV", () => {
  const input = (charge: Charge) => ({ charge, sector: "commercial" as const, organizationName: "X", kind: { fr: "Loyer", en: "Rent" }, partyName: "=Alex", propertyName: null });
  const entry = (day: string, amountCents: number) => ({ amountCents, paidOn: new Date(`${day}T00:00:00Z`), source: "manual" });
  const report = buildPayments([
    input(pending({ payments: [entry("2026-11-30", 1), entry("2026-12-01", 20), entry("2026-12-31", 300), entry("2027-01-01", 4000)] })),
    input(pending({ _id: "c2", paidCents: 500 })),
  ], { from: "2026-12-01", to: "2027-01-01" });
  assert.deepEqual(report.rows.map((row) => row.amountCents), [300, 20]);
  assert.equal(report.totalCents, 320);
  assert.deepEqual(report.undated, { count: 1, totalCents: 500 });
  const csv = paymentsToCsv(report, () => "Commercial", "fr");
  assert.match(csv, /Total;;;;;;3,20/);
  assert.match(csv, /'=Alex/, "une cellule ne peut pas devenir une formule");
});
