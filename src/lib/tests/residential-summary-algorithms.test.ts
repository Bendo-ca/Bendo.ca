import assert from "node:assert/strict";
import test from "node:test";
import { summarizeResidential } from "@/lib/sectors/residential-summary";

const now = new Date("2026-12-28T12:00:00Z");

test("un portefeuille vide donne des zéros sans diviser par zéro", () => {
  const summary = summarizeResidential({ properties: [], activeLeases: 0, expiringLeases: 0, openInvoices: [], now });
  assert.equal(summary.properties, 0);
  assert.equal(summary.units, 0);
  assert.equal(summary.occupancyPct, 0);
  assert.deepEqual(summary.alerts, []);
});

test("les logements se comptent comme dans l'ancien tableau de bord", () => {
  const summary = summarizeResidential({
    properties: [
      // Immeuble à plusieurs logements : le nombre de logements vient de la liste.
      { isMultiUnit: true, units: [{ status: "occupied", rentAmount: 1200 }, { status: "available", rentAmount: 1100 }, { status: "occupied", rentAmount: 950.5 }] },
      // Plusieurs logements déclarés sans liste détaillée : on retient le total déclaré.
      { isMultiUnit: true, totalUnits: 4 },
      // Propriété à logement unique : toujours un.
      { isMultiUnit: false, units: [{ status: "occupied", rentAmount: 2000 }] },
      { },
    ],
    activeLeases: 3,
    expiringLeases: 0,
    openInvoices: [],
    now,
  });
  assert.equal(summary.properties, 4);
  assert.equal(summary.units, 3 + 4 + 1 + 1);
  assert.equal(summary.occupiedUnits, 3);
  assert.equal(summary.occupancyPct, 33.3);
  // Loyers des seuls logements occupés, convertis des dollars vers les cents sans erreur d'arrondi.
  assert.equal(summary.inPlaceMonthlyCents, 120000 + 95050 + 200000);
});

test("les montants à recevoir et en retard ignorent les soldes nuls et les dates futures", () => {
  const summary = summarizeResidential({
    properties: [],
    activeLeases: 1,
    expiringLeases: 2,
    openInvoices: [
      { balanceRemaining: 500, dueDate: "2026-12-01T00:00:00Z" },
      { balanceRemaining: 0.1, dueDate: new Date("2026-11-01T00:00:00Z") },
      { balanceRemaining: 0, dueDate: "2026-11-01T00:00:00Z" },
      { balanceRemaining: -20, dueDate: "2026-11-01T00:00:00Z" },
      { balanceRemaining: 300, dueDate: "2027-01-15T00:00:00Z" },
      { balanceRemaining: 40, dueDate: null },
    ],
    now,
  });
  assert.equal(summary.openReceivablesCents, 50000 + 10 + 30000 + 4000);
  assert.equal(summary.overdueReceivablesCents, 50000 + 10);
  assert.deepEqual(summary.alerts, [
    { id: "overdue_invoices", severity: "high", count: 2 },
    { id: "expiring_leases", severity: "medium", count: 2 },
  ]);
});

test("des données incohérentes ne produisent ni NaN ni occupation au-dessus de 100 %", () => {
  const summary = summarizeResidential({
    properties: [{ isMultiUnit: false, units: [{ status: "occupied", rentAmount: Number.NaN }, { status: "occupied", rentAmount: -50 }] }],
    activeLeases: 0,
    expiringLeases: 0,
    openInvoices: [{ balanceRemaining: Number.NaN, dueDate: "pas une date" }],
    now,
  });
  assert.equal(summary.units, 1);
  assert.equal(summary.occupiedUnits, 2);
  assert.equal(summary.occupancyPct, 100);
  assert.equal(summary.inPlaceMonthlyCents, 0);
  assert.equal(summary.openReceivablesCents, 0);
  assert.ok(Object.values(summary).every((value) => typeof value !== "number" || Number.isFinite(value)));
});
