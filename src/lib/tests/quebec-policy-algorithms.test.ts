import assert from "node:assert/strict";
import test from "node:test";
import { Invoice } from "@/models";
import { quoteCheckout } from "@/lib/checkout/checkout-algorithms";
import {
  QuebecRuleError,
  depositAmountAllowed,
  isQuebecRules,
  lateFeeAmountAllowed,
  lateFeesAllowed,
  legalJurisdiction,
  securityDepositsAllowed,
} from "@/lib/legal/quebec-policy";
import { computeLateFee } from "@/lib/services/late-fee-automation.service";
import {
  lateFeeConfigSchema,
  leaseTermsSchema,
  unitSchema,
} from "@/lib/validations";

const KEY = "NEXT_PUBLIC_LEGAL_JURISDICTION";

/** Runs `fn` with the jurisdiction setting forced, then puts the previous value back. */
function withJurisdiction<T>(value: string | undefined, fn: () => T): T {
  const previous = process.env[KEY];
  if (value === undefined) delete process.env[KEY];
  else process.env[KEY] = value;
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env[KEY];
    else process.env[KEY] = previous;
  }
}

const LATE_FEE_CONFIG = {
  enabled: true,
  gracePeriodDays: 5,
  feeType: "fixed" as const,
  feeAmount: 50,
};

test("Quebec rules are the default when nothing is configured", () => {
  withJurisdiction(undefined, () => {
    assert.equal(legalJurisdiction(), "quebec");
    assert.equal(isQuebecRules(), true);
    assert.equal(securityDepositsAllowed(), false);
    assert.equal(lateFeesAllowed(), false);
  });
});

test("an unknown or empty value never switches the protections off", () => {
  for (const value of ["", "quebec", "QUEBEC", "ontario", "false", "0", "off"]) {
    withJurisdiction(value, () => {
      assert.equal(isQuebecRules(), true, `value "${value}" must keep Quebec rules`);
    });
  }
});

test("only an explicit 'none' disables the rules (case and spaces ignored)", () => {
  for (const value of ["none", "NONE", "  None  "]) {
    withJurisdiction(value, () => {
      assert.equal(legalJurisdiction(), "none");
      assert.equal(securityDepositsAllowed(), true);
      assert.equal(lateFeesAllowed(), true);
    });
  }
});

test("deposit and late-fee amounts are forced to 0 under Quebec rules only", () => {
  withJurisdiction(undefined, () => {
    assert.equal(depositAmountAllowed(1500), 0);
    assert.equal(lateFeeAmountAllowed(50), 0);
  });
  withJurisdiction("none", () => {
    assert.equal(depositAmountAllowed(1500), 1500);
    assert.equal(lateFeeAmountAllowed(50), 50);
  });
});

test("lease terms: deposits and late fee are stored as 0, rent is untouched", () => {
  withJurisdiction(undefined, () => {
    const terms = leaseTermsSchema.parse({
      rentAmount: 1450,
      securityDeposit: 1450,
      petDeposit: 300,
      lateFee: 50,
      paymentConfig: { lateFeeConfig: { ...LATE_FEE_CONFIG } },
    });
    assert.equal(terms.rentAmount, 1450);
    assert.equal(terms.securityDeposit, 0);
    assert.equal(terms.petDeposit, 0);
    assert.equal(terms.lateFee, 0);
    assert.equal(terms.paymentConfig?.lateFeeConfig.enabled, false);
  });
});

test("lease terms keep the amounts outside Quebec rules", () => {
  withJurisdiction("none", () => {
    const terms = leaseTermsSchema.parse({
      rentAmount: 1450,
      securityDeposit: 1450,
      petDeposit: 300,
      lateFee: 50,
      paymentConfig: { lateFeeConfig: { ...LATE_FEE_CONFIG } },
    });
    assert.equal(terms.securityDeposit, 1450);
    assert.equal(terms.petDeposit, 300);
    assert.equal(terms.lateFee, 50);
    assert.equal(terms.paymentConfig?.lateFeeConfig.enabled, true);
  });
});

test("a partial lease update that omits deposits does not invent them", () => {
  withJurisdiction(undefined, () => {
    const patch = leaseTermsSchema.partial().parse({ rentAmount: 1500 });
    assert.equal(patch.rentAmount, 1500);
    assert.equal("securityDeposit" in patch && patch.securityDeposit !== undefined, false);
    assert.equal(patch.lateFee, undefined);
  });
});

test("the late-fee config can never be switched on under Quebec rules", () => {
  withJurisdiction(undefined, () => {
    assert.equal(lateFeeConfigSchema.parse(LATE_FEE_CONFIG).enabled, false);
    assert.equal(lateFeeConfigSchema.parse({ feeAmount: 0 }).enabled, false);
  });
  withJurisdiction("none", () => {
    assert.equal(lateFeeConfigSchema.parse(LATE_FEE_CONFIG).enabled, true);
  });
});

test("computeLateFee returns 0 under Quebec rules, even for an old enabled config", () => {
  withJurisdiction(undefined, () => {
    assert.equal(computeLateFee(1_000, 30, LATE_FEE_CONFIG), 0);
  });
  withJurisdiction("none", () => {
    assert.equal(computeLateFee(1_000, 30, LATE_FEE_CONFIG), 50);
  });
});

test("an invoice refuses to receive a late fee under Quebec rules", () => {
  withJurisdiction(undefined, () => {
    const invoice = new Invoice();
    assert.throws(() => invoice.addLateFee(50), QuebecRuleError);
    assert.equal(invoice.lateFeeAmount ?? 0, 0);
  });
});

test("the checkout quote never asks for a security or pet deposit under Quebec rules", () => {
  withJurisdiction(undefined, () => {
    const quote = quoteCheckout({
      monthlyRent: 1200,
      securityDeposit: 1200,
      moveInDate: "2026-09-01",
      termMonths: 12,
      pets: 2,
    });
    assert.equal(quote.securityDeposit, 0);
    assert.equal(quote.petDeposit, 0);
    assert.equal(
      quote.lines.some((line) => /deposit/i.test(line.id)),
      false,
      "no deposit line may appear in the itemised quote",
    );
    assert.equal(
      quote.dueAtSigning,
      Math.round((quote.firstMonthRent + quote.applicationFee) * 100) / 100,
    );
  });
});

test("the checkout quote still itemises deposits outside Quebec rules", () => {
  withJurisdiction("none", () => {
    const quote = quoteCheckout({
      monthlyRent: 1200,
      securityDeposit: 1200,
      moveInDate: "2026-09-01",
      termMonths: 12,
      pets: 1,
    });
    assert.equal(quote.securityDeposit, 1200);
    assert.ok(quote.petDeposit > 0);
  });
});

test("a unit cannot be saved with a deposit under Quebec rules", () => {
  withJurisdiction(undefined, () => {
    assert.equal(unitSchema.shape.securityDeposit.parse(1200), 0);
    assert.equal(unitSchema.shape.rentAmount.parse(1200), 1200);
  });
  withJurisdiction("none", () => {
    assert.equal(unitSchema.shape.securityDeposit.parse(1200), 1200);
  });
});
