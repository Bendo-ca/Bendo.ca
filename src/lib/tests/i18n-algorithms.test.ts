import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  languageOfLocale,
  localeForLanguage,
  otherLanguage,
  parseLanguage,
  resolveLanguage,
} from "@/lib/i18n/config";
import { apiMessageKey, tApi } from "@/lib/i18n/api-messages";
import { translate } from "@/lib/i18n/server";
import { DEFAULT_PUBLIC_SITE_CONFIG } from "@/lib/public-site/defaults";
import { DEFAULT_PUBLIC_SITE_CONFIG_FR } from "@/lib/public-site/defaults.fr";
import {
  getDefaultPublicSiteConfig,
  resolvePublicSiteConfig,
  stripDefaultCopy,
} from "@/lib/public-site/content";

const LOCALES_DIR = path.join(process.cwd(), "src", "locales");

function readCatalog(language: string, file: string): Record<string, string> {
  return JSON.parse(readFileSync(path.join(LOCALES_DIR, language, `${file}.json`), "utf8"));
}

/** Pour chaque fichier du catalogue anglais, l'équivalent français doit exister. */
const CATALOG_FILES = readdirSync(path.join(LOCALES_DIR, "en"))
  .filter((name) => name.endsWith(".json"))
  .map((name) => name.replace(/\.json$/, ""));

// Ensemble sans doublons : un français comme « prête{plural} » peut répéter une variable.
const tokensOf = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

test("la langue par défaut est le français et seules fr / en sont proposées", () => {
  assert.equal(DEFAULT_LANGUAGE, "fr");
  assert.deepEqual([...LANGUAGES], ["fr", "en"]);
  assert.equal(resolveLanguage(undefined), "fr");
  assert.equal(resolveLanguage("de"), "fr");
  assert.equal(resolveLanguage("EN"), "en");
});

test("parseLanguage accepte les variantes régionales et refuse le reste", () => {
  assert.equal(parseLanguage("fr-CA"), "fr");
  assert.equal(parseLanguage("en_US"), "en");
  assert.equal(parseLanguage(" FR "), "fr");
  assert.equal(parseLanguage("es"), null);
  assert.equal(parseLanguage(""), null);
  assert.equal(parseLanguage(42), null);
  assert.equal(parseLanguage(null), null);
});

test("les régions et la langue opposée sont cohérentes", () => {
  assert.equal(localeForLanguage("fr"), "fr-CA");
  assert.equal(localeForLanguage("en"), "en-CA");
  assert.equal(languageOfLocale("fr-CA"), "fr");
  assert.equal(languageOfLocale("en-CA"), "en");
  assert.equal(languageOfLocale("ar"), null);
  assert.equal(otherLanguage("fr"), "en");
  assert.equal(otherLanguage("en"), "fr");
});

test("chaque fichier du catalogue anglais a son équivalent français complet", () => {
  assert.ok(CATALOG_FILES.length >= 20);
  for (const file of CATALOG_FILES) {
    const en = readCatalog("en", file);
    const fr = readCatalog("fr", file);
    const missing = Object.keys(en).filter((key) => !(key in fr));
    assert.deepEqual(missing, [], `clés absentes en français dans ${file}.json`);
  }
});

test("les traductions françaises ne sont jamais vides et gardent les mêmes {variables}", () => {
  for (const file of CATALOG_FILES) {
    const en = readCatalog("en", file);
    const fr = readCatalog("fr", file);
    for (const [key, english] of Object.entries(en)) {
      const french = fr[key];
      assert.ok(typeof french === "string" && french.trim().length > 0, `${file}: « ${key} » vide en français`);
      assert.deepEqual(tokensOf(french), tokensOf(english), `${file}: « ${key} » n'a pas les mêmes {variables}`);
    }
  }
});

test("les nouveaux écrans (public, auth, home, errors) sont réellement traduits", () => {
  for (const file of ["public", "auth", "home", "errors"]) {
    const en = readCatalog("en", file);
    const fr = readCatalog("fr", file);
    let identical = 0;
    for (const key of Object.keys(en)) if (fr[key] === en[key] && en[key].length > 12) identical++;
    // Quelques textes (courriel, sigles, noms de produits) sont identiques : on tolère peu d'exceptions.
    assert.ok(identical <= Math.ceil(Object.keys(en).length * 0.08), `${file}.json : trop de textes non traduits (${identical})`);
  }
});

test("tApi traduit les messages connus du serveur et laisse passer les autres", () => {
  const catalog: Record<string, string> = {
    [apiMessageKey("Invalid or expired reset token")]: "Jeton de réinitialisation invalide ou expiré",
  };
  const t = (key: string, options?: { defaultValue?: string }) => catalog[key] ?? options?.defaultValue ?? key;
  assert.equal(tApi(t, "Invalid or expired reset token"), "Jeton de réinitialisation invalide ou expiré");
  assert.equal(tApi(t, "  Invalid or expired reset token "), "Jeton de réinitialisation invalide ou expiré");
  assert.equal(tApi(t, "Message inconnu"), "Message inconnu");
  assert.equal(tApi(t, undefined, "Secours"), "Secours");
  assert.equal(tApi(t, "   ", "Secours"), "Secours");
});

test("les messages d'erreur d'API de l'authentification existent en français", () => {
  const en = readCatalog("en", "errors");
  const fr = readCatalog("fr", "errors");
  for (const message of [
    "Invalid or expired reset token",
    "Password has been reset successfully",
    "Failed to reset password",
    "Invalid or expired invitation token",
    "An account with this email already exists",
    "Token is required",
  ]) {
    const key = apiMessageKey(message);
    assert.equal(en[key], message, `${key} (anglais)`);
    assert.ok(fr[key] && fr[key] !== message, `${key} (français)`);
  }
});

test("le site public par défaut est en français sans copier l'anglais", () => {
  const fr = getDefaultPublicSiteConfig("fr");
  const en = getDefaultPublicSiteConfig("en");
  assert.equal(fr, DEFAULT_PUBLIC_SITE_CONFIG_FR);
  assert.equal(en.home.hero.title, DEFAULT_PUBLIC_SITE_CONFIG.home.hero.title);
  assert.notEqual(fr.home.hero.title, en.home.hero.title);
  assert.notEqual(fr.nav.links[0]?.label, en.nav.links[0]?.label);
  // La structure est la même : aucune page ni section ne disparaît en français.
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
  assert.equal(fr.home.faq.categories.length, en.home.faq.categories.length);
});

test("resolvePublicSiteConfig rend le français ou l'anglais selon la langue demandée", () => {
  const fr = resolvePublicSiteConfig({}, "fr");
  const en = resolvePublicSiteConfig({}, "en");
  assert.equal(fr.home.hero.title, DEFAULT_PUBLIC_SITE_CONFIG_FR.home.hero.title);
  assert.equal(en.home.hero.title, DEFAULT_PUBLIC_SITE_CONFIG.home.hero.title);
  // Sans argument, le comportement historique (anglais) est inchangé.
  assert.equal(resolvePublicSiteConfig({}).home.hero.title, en.home.hero.title);
});

test("un texte personnalisé dans l'éditeur s'affiche dans les deux langues", () => {
  const raw = { home: { hero: { title: "Bienvenue chez Dupont Immobilier" } } };
  assert.equal(resolvePublicSiteConfig(raw, "fr").home.hero.title, "Bienvenue chez Dupont Immobilier");
  assert.equal(resolvePublicSiteConfig(raw, "en").home.hero.title, "Bienvenue chez Dupont Immobilier");
});

test("une copie enregistrée du texte par défaut ne fige pas la page dans une seule langue", () => {
  // L'éditeur enregistre la configuration complète : ici, tout l'anglais par défaut a été sauvegardé tel quel.
  const savedWholeEnglishConfig = JSON.parse(JSON.stringify(DEFAULT_PUBLIC_SITE_CONFIG));
  assert.equal(resolvePublicSiteConfig(savedWholeEnglishConfig, "fr").home.hero.title, DEFAULT_PUBLIC_SITE_CONFIG_FR.home.hero.title);
  assert.equal(resolvePublicSiteConfig(savedWholeEnglishConfig, "en").home.hero.title, DEFAULT_PUBLIC_SITE_CONFIG.home.hero.title);
  const stripped = stripDefaultCopy(savedWholeEnglishConfig) as Record<string, unknown>;
  assert.equal(JSON.stringify(stripped).includes(DEFAULT_PUBLIC_SITE_CONFIG.home.hero.title), false);
});

test("stripDefaultCopy garde ce qui n'est pas du texte par défaut et tolère les valeurs étranges", () => {
  assert.equal(stripDefaultCopy(null), null);
  assert.equal(stripDefaultCopy("texte"), "texte");
  assert.deepEqual(stripDefaultCopy([1, 2]), [1, 2]);
  const kept = stripDefaultCopy({ brand: { name: "Mon entreprise" } }) as { brand: { name: string } };
  assert.equal(kept.brand.name, "Mon entreprise");
});

test("les pages juridiques existent en anglais (traduction de courtoisie) sans perdre un seul « À compléter »", () => {
  const fr = getDefaultPublicSiteConfig("fr").companyPages;
  const en = getDefaultPublicSiteConfig("en").companyPages;
  for (const page of [
    "privacyPolicy",
    "termsOfService",
    "paymentTerms",
    "cookiePolicy",
    "securityTrustCentre",
    "accessibility",
    "quebecTalLegalInformation",
  ] as const) {
    const french = JSON.stringify(fr[page]);
    const english = JSON.stringify(en[page]);
    assert.notEqual(english, french, `${page} : pas de version anglaise`);
    assert.equal(en[page].blocks.length, fr[page].blocks.length, `${page} : sections manquantes`);
    // Chaque champ à remplir reste signalé, dans la langue du texte, pour qu'aucun ne passe inaperçu.
    assert.equal(
      (english.match(/\[To be completed/g) ?? []).length,
      (french.match(/\[À compléter/g) ?? []).length,
      `${page} : nombre de champs à compléter différent`,
    );
    assert.ok(!english.includes("À compléter"), `${page} : texte à compléter resté en français`);
    // Les liens externes (TAL, Éducaloi, CAI) ne changent pas.
    assert.deepEqual(
      en[page].blocks.map((block) => block.href),
      fr[page].blocks.map((block) => block.href),
    );
    assert.match(en[page].description, /French version prevails/);
  }
});

test("les visiteurs anglais voient les pages juridiques en anglais, les francophones en français", () => {
  const en = resolvePublicSiteConfig({}, "en").companyPages.privacyPolicy;
  const fr = resolvePublicSiteConfig({}, "fr").companyPages.privacyPolicy;
  assert.equal(en.heading, "Privacy Policy");
  assert.equal(fr.heading, "Politique de confidentialité");
  // Une copie de l'anglais enregistrée par l'éditeur ne fige pas les pages juridiques françaises.
  const savedFromEnglishEditor = JSON.parse(JSON.stringify(getDefaultPublicSiteConfig("en")));
  assert.equal(
    resolvePublicSiteConfig(savedFromEnglishEditor, "fr").companyPages.privacyPolicy.heading,
    "Politique de confidentialité",
  );
});

test("les courriels transactionnels existent en français et en anglais", () => {
  const subjects = [
    "emails.invitation.subject",
    "emails.reset.subject",
    "emails.change.subject",
    "emails.verify.subject",
    "emails.activated.subject",
    "emails.pay.subjectOverdue",
    "emails.pay.subjectReminder",
    "emails.notice.subjectOverdue",
    "emails.notice.subjectUpcoming",
    "emails.lease.subject",
    "emails.contact.subject",
  ];
  for (const key of subjects) {
    const values = { appName: "Bendo", days: 7, reference: "REF-1" };
    const fr = translate("fr", key, values);
    const en = translate("en", key, values);
    assert.ok(fr && fr !== key, `${key} : manque en français`);
    assert.ok(en && en !== key, `${key} : manque en anglais`);
    assert.notEqual(fr, en, `${key} : même texte dans les deux langues`);
    assert.ok(!/\{\w+\}/.test(fr), `${key} : variable non remplacée en français`);
  }
  assert.match(translate("fr", "emails.footer.rights", { year: 2026, appName: "Bendo" }), /Tous droits réservés/);
  assert.match(translate("en", "emails.footer.rights", { year: 2026, appName: "Bendo" }), /All rights reserved/);
  assert.equal(translate("fr", "emails.hello", { name: "Marie" }), "Bonjour <strong>Marie</strong>,");
});
