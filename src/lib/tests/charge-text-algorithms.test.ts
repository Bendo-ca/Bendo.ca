import assert from "node:assert/strict";
import test from "node:test";
import { localizedChargeDescription } from "../sectors/charge-text";

const rent = { fr: "Loyer", en: "Rent" };

test("la description bilingue de la facturation automatique s'affiche dans une seule langue", () => {
  assert.equal(localizedChargeDescription("Loyer / Rent 2026-12", rent, "fr"), "Loyer 2026-12");
  assert.equal(localizedChargeDescription("Loyer / Rent 2026-12", rent, "en"), "Rent 2026-12");
});

test("un texte écrit à la main ou d'un autre genre n'est jamais modifié", () => {
  assert.equal(localizedChargeDescription("Frais de déménagement", rent, "fr"), "Frais de déménagement");
  assert.equal(localizedChargeDescription("Repas / Meals 2026-12", rent, "en"), "Repas / Meals 2026-12");
  assert.equal(localizedChargeDescription("Loyer / Rent 2026-12", undefined, "en"), "Loyer / Rent 2026-12");
  assert.equal(localizedChargeDescription("", rent, "fr"), "");
});
