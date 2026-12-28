import test from "node:test";
import assert from "node:assert/strict";
import { publicSiteConfigSchema } from "../validations";
import { resolvePublicSiteConfig } from "../public-site/content";
import { defaultSections } from "../public-site/home-defaults";
import { localizeSections } from "../public-site/home-sections";
import {
  estimate,
  membershipPlans,
  cad,
} from "../../components/marketing/membershipPlans";

test("all homepage defaults validate and drafts are independent", () => {
  publicSiteConfigSchema.parse({ home: { sections: defaultSections } });
  const draft = resolvePublicSiteConfig({}).home.sections;
  draft.core.en.heading = "Changed";
  assert.deepEqual(resolvePublicSiteConfig({}).home.sections, defaultSections);
});

test("localized edits and shared pricing survive a settings round trip", () => {
  const sections = {
    core: { en: { heading: "Operations" }, fr: { heading: "Gestion" } },
    security: { enabled: false },
    pricing: { shared: { professionalMonthlyCAD: "199.50" } },
    calculator: { shared: { discountPercent: "10" } },
  };
  const saved = publicSiteConfigSchema.parse({ home: { sections } });
  const restored = resolvePublicSiteConfig(JSON.parse(JSON.stringify(saved)))
    .home.sections;
  assert.equal(restored.security.enabled, false);
  assert.equal(localizeSections(restored, false).core.heading, "Operations");
  const fr = localizeSections(restored, true);
  assert.equal(fr.core.heading, "Gestion");
  const plan = membershipPlans(fr.pricing)[1];
  assert.match(cad(plan.base, false), /199\.50/);
  assert.equal(
    estimate(plan, 150, true, Number(fr.calculator.discountPercent)).year,
    296460,
  );
});

test("invalid patches are rejected and malformed stored fields fall back", () => {
  for (const sections of [
    { propertyTypes: { shared: { residentialImage: "/../private.png" } } },
    { pricing: { shared: { professionalMonthlyCAD: "-1" } } },
    { portfolio: { shared: { revenueSeries: "1,2" } } },
    { security: { enabled: "false" } },
    { core: { en: { unknown: "x" } } },
  ]) {
    assert.equal(
      publicSiteConfigSchema.safeParse({ home: { sections } }).success,
      false,
    );
    assert.deepEqual(
      resolvePublicSiteConfig({ home: { sections } }).home.sections,
      defaultSections,
    );
  }
});
