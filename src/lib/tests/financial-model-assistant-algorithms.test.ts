import assert from "node:assert/strict";
import test from "node:test";
import {
  parseToolArguments,
  redactAssistantTrainingText,
} from "@/lib/services/financial-model-assistant.service";

test("assistant training redaction removes direct identifiers", () => {
  const text =
    "Email john@example.com phone +1 514-555-1212 address 123 Rue Sainte-Catherine postal H2X 1Y4 SIN 123 456 789 account 001-ABCDEF";
  const redacted = redactAssistantTrainingText(text);
  assert.ok(!redacted.includes("john@example.com"));
  assert.ok(!redacted.includes("514-555-1212"));
  assert.ok(!redacted.includes("123 Rue Sainte-Catherine"));
  assert.ok(!redacted.includes("H2X 1Y4"));
  assert.ok(!redacted.includes("123 456 789"));
  assert.ok(!redacted.includes("001-ABCDEF"));
  assert.match(redacted, /\[EMAIL\]/);
  assert.match(redacted, /\[PHONE\]/);
  assert.match(redacted, /\[ADDRESS\]/);
  assert.match(redacted, /\[POSTAL_CODE\]/);
  assert.match(redacted, /\[GOV_ID\]/);
  assert.match(redacted, /\[ACCOUNT_REF\]/);
});

test("tool argument parsing rejects malformed and nonnumeric changes", () => {
  assert.deepEqual(parseToolArguments("{not-json"), {});
  assert.deepEqual(parseToolArguments(JSON.stringify({ changes: "bad" })), {
    changes: {},
  });
  assert.deepEqual(
    parseToolArguments(
      JSON.stringify({
        changes: {
          expenseGrowthRate: 0.04,
          ignoredString: "0.2",
          badNumber: Number.NaN,
        },
      }),
    ),
    { changes: { expenseGrowthRate: 0.04 } },
  );
});
