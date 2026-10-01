import assert from "node:assert/strict";
import test from "node:test";
import { inferQuebecTaxClass, rl31Readiness, sanitizeSpreadsheetText } from "@/lib/finance/quebec-toolkit";

test("infers Quebec GST/QST property classifications conservatively", () => {
  assert.equal(inferQuebecTaxClass("apartment", ["apartment"]), "residential_exempt_review");
  assert.equal(inferQuebecTaxClass("retail", ["retail"]), "commercial_taxable_review");
  assert.equal(inferQuebecTaxClass("mixed", ["apartment", "retail"]), "mixed_use_review");
  assert.equal(inferQuebecTaxClass("other", ["other"]), "needs_review");
});

test("RL-31 readiness reports missing fields instead of pretending complete", () => {
  assert.deepEqual(
    rl31Readiness({ dwellingNumber: "101", civicAddress: "1 Rue A", tenantName: "A B", occupancyStart: "2026-01-01", occupancyEnd: "2026-12-31" }),
    { status: "ready_for_review", missing: [] },
  );
  const incomplete = rl31Readiness({ dwellingNumber: "", civicAddress: "1 Rue A" });
  assert.equal(incomplete.status, "missing_information");
  assert.ok(incomplete.missing.includes("tenant name"));
});

test("spreadsheet text is escaped for formula injection", () => {
  assert.equal(sanitizeSpreadsheetText("=1+1"), "'=1+1");
  assert.equal(sanitizeSpreadsheetText("Normal"), "Normal");
});
