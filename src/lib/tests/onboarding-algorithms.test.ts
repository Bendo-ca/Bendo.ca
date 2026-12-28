import assert from "node:assert/strict";
import test from "node:test";
import { nextOnboardingStep } from "@/lib/platform/onboarding";

test("onboarding cannot skip a missing prerequisite", () => {
  const complete = { organizationComplete: true, industries: ["residential"], portfolioComplete: true, subscriptionAuthorized: true, importComplete: true };
  assert.equal(nextOnboardingStep({ ...complete, organizationComplete: false }), "organization");
  assert.equal(nextOnboardingStep({ ...complete, industries: ["commercial"] }), "industries");
  assert.equal(nextOnboardingStep({ ...complete, portfolioComplete: false }), "portfolio");
  assert.equal(nextOnboardingStep({ ...complete, subscriptionAuthorized: false }), "subscription");
  assert.equal(nextOnboardingStep({ ...complete, importComplete: false }), "import");
  assert.equal(nextOnboardingStep(complete), "complete");
});
