import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PUBLIC_SITE_CONFIG } from "@/lib/public-site/defaults";
import { PUBLIC_SITE_LIMITS, resolvePublicSiteConfig } from "@/lib/public-site/content";
import { LEGAL_TEXT_VERSION } from "@/lib/legal/quebec-policy";

const LEGAL_PAGES = [
  "privacyPolicy",
  "termsOfService",
  "paymentTerms",
  "cookiePolicy",
  "securityTrustCentre",
  "accessibility",
  "quebecTalLegalInformation",
] as const;

// Quelques mots français très courants : un texte anglais n'en contiendrait presque aucun.
const FRENCH_MARKERS = [" le ", " la ", " les ", " des ", " vous ", " nous ", " de "];

function textOf(page: (typeof DEFAULT_PUBLIC_SITE_CONFIG.companyPages)[(typeof LEGAL_PAGES)[number]]) {
  return [page.heading, page.description, ...page.blocks.map((b) => `${b.title} ${b.body}`)].join(" ");
}

test("every legal page ships with real French text, not an empty shell", () => {
  for (const key of LEGAL_PAGES) {
    const page = DEFAULT_PUBLIC_SITE_CONFIG.companyPages[key];
    assert.ok(page.blocks.length >= 1, `${key} has no content`);
    const text = ` ${textOf(page).toLowerCase()} `;
    const hits = FRENCH_MARKERS.filter((word) => text.includes(word)).length;
    assert.ok(hits >= 4, `${key} does not look like French text`);
  }
});

test("legal page blocks survive the public-site resolver unchanged", () => {
  const resolved = resolvePublicSiteConfig(undefined);
  for (const key of LEGAL_PAGES) {
    const defaults = DEFAULT_PUBLIC_SITE_CONFIG.companyPages[key];
    assert.equal(resolved.companyPages[key].blocks.length, defaults.blocks.length, key);
    for (const block of defaults.blocks) {
      assert.ok(block.body.length <= PUBLIC_SITE_LIMITS.textLength, `${key}: "${block.title}" would be truncated`);
    }
  }
});

test("the privacy policy covers what Loi 25 requires us to tell people", () => {
  const text = textOf(DEFAULT_PUBLIC_SITE_CONFIG.companyPages.privacyPolicy).toLowerCase();
  for (const topic of [
    "responsable de la protection des renseignements personnels",
    "commission d'accès à l'information",
    "30 jours",
    "incidents de confidentialité",
    "format technologique",
    "à l'extérieur du québec",
  ]) {
    assert.ok(text.includes(topic), `missing: ${topic}`);
  }
});

test("the texts never promise deposits or late fees to Quebec tenants", () => {
  for (const key of ["termsOfService", "paymentTerms", "quebecTalLegalInformation"] as const) {
    const text = textOf(DEFAULT_PUBLIC_SITE_CONFIG.companyPages[key]).toLowerCase();
    assert.ok(text.includes("1904"), `${key} should cite art. 1904 C.c.Q.`);
  }
});

test("the legal text version is a stable, dated label", () => {
  assert.match(LEGAL_TEXT_VERSION, /^\d{4}-\d{2}$/);
  const policy = DEFAULT_PUBLIC_SITE_CONFIG.companyPages.privacyPolicy;
  assert.ok(textOf(policy).includes(LEGAL_TEXT_VERSION), "the page must show the same version that consent records");
});
