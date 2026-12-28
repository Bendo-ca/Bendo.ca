import assert from "node:assert/strict";
import test from "node:test";
import {
  MARKETPLACE_PAGE_KEYS,
  demoListingsAllowed,
  marketplaceEnabled,
  withMarketplaceSwitch,
} from "@/lib/marketplace/policy";
import { DEFAULT_PUBLIC_SITE_CONFIG } from "@/lib/public-site/defaults";
import {
  isPublicPageEnabled,
  resolvePublicSiteConfig,
  visibleNavLinks,
} from "@/lib/public-site/content";

const KEY = "MARKETPLACE_ENABLED";

/** Runs `fn` with the switch forced, then puts the previous value back. */
function withSwitch<T>(value: string | undefined, fn: () => T): T {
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

test("the public marketplace is OFF unless the switch says otherwise", () => {
  assert.equal(withSwitch(undefined, marketplaceEnabled), false);
  assert.equal(withSwitch("", marketplaceEnabled), false);
  assert.equal(withSwitch("false", marketplaceEnabled), false);
  assert.equal(withSwitch("0", marketplaceEnabled), false);
  assert.equal(withSwitch("nope", marketplaceEnabled), false);
  // A typo must never open the public pages.
  assert.equal(withSwitch("ture", marketplaceEnabled), false);
});

test("the switch turns ON for the usual spellings, whatever the case or spaces", () => {
  for (const value of ["true", "TRUE", " True ", "1", "yes", "on", "oui"]) {
    assert.equal(withSwitch(value, marketplaceEnabled), true, value);
  }
});

test("the switch is read on every call, so a restart is enough to flip it", () => {
  assert.equal(withSwitch("true", marketplaceEnabled), true);
  assert.equal(withSwitch(undefined, marketplaceEnabled), false);
  assert.equal(withSwitch("true", marketplaceEnabled), true);
});

test("with the marketplace off, the browse and detail pages are closed for visitors", () => {
  const config = resolvePublicSiteConfig(undefined);
  assert.equal(isPublicPageEnabled(config, "properties"), true, "default config has them on");

  const closed = withMarketplaceSwitch(config, false);
  for (const key of MARKETPLACE_PAGE_KEYS) {
    assert.equal(isPublicPageEnabled(closed, key), false, key);
  }
  // The rest of the marketing site is untouched.
  assert.equal(isPublicPageEnabled(closed, "home"), true);
  assert.equal(isPublicPageEnabled(closed, "contact"), true);
});

test("with the marketplace off, no navigation link leads to a closed page", () => {
  const closed = withMarketplaceSwitch(resolvePublicSiteConfig(undefined), false);
  const hrefs = visibleNavLinks(closed).map((link) => link.href);
  assert.ok(!hrefs.some((href) => href.startsWith("/properties")), hrefs.join(", "));
  // Le menu garde ses liens de la page d'accueil (« Tarifs » vise maintenant /#pricing) et la
  // page Contact reste ouverte même quand la vitrine est éteinte.
  assert.ok(hrefs.length > 0, "le menu public ne doit pas devenir vide");
  assert.equal(isPublicPageEnabled(closed, "contact"), true);
});

test("turning the marketplace back on gives the pages back exactly as the admin had set them", () => {
  const stored = resolvePublicSiteConfig({ pages: { properties: { enabled: false } } });
  // The admin had switched "properties" off on purpose: it stays off after the switch is on.
  const on = withMarketplaceSwitch(stored, true);
  assert.equal(isPublicPageEnabled(on, "properties"), false);
  assert.equal(isPublicPageEnabled(on, "propertyDetail"), true);
  assert.equal(on, stored, "no copy is made when nothing has to change");
});

test("switching off never writes into the stored configuration object", () => {
  const stored = resolvePublicSiteConfig(undefined);
  withMarketplaceSwitch(stored, false);
  assert.equal(stored.pages.properties.enabled, true);
  assert.equal(stored.pages.propertyDetail.enabled, true);
});

test("fake demo listings are never shown on a production server", () => {
  const env = process.env as Record<string, string | undefined>;
  const previous = env.NODE_ENV;
  try {
    env.NODE_ENV = "production";
    assert.equal(demoListingsAllowed(), false);
    env.NODE_ENV = "development";
    assert.equal(demoListingsAllowed(), true);
  } finally {
    env.NODE_ENV = previous;
  }
});

test("the shipped site copy describes a management tool and states no illegal Québec practice", () => {
  const text = JSON.stringify(DEFAULT_PUBLIC_SITE_CONFIG.home).toLowerCase();
  assert.ok(!text.includes("find your next home"));
  assert.ok(!text.includes("a small flat late fee applies"));
  assert.ok(!text.includes("deposit equal to one month"));
  // The invented phone number and street address are gone from the contact defaults.
  const contact = JSON.stringify(DEFAULT_PUBLIC_SITE_CONFIG.contact);
  assert.ok(!contact.includes("555"));
  assert.ok(!contact.includes("Harbor St"));
});
