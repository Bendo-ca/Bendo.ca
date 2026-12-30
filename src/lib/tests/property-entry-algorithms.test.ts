import assert from "node:assert/strict";
import test from "node:test";
import { decidePropertyEntry } from "@/lib/platform/property-entry";
import type { PropertySector } from "@/lib/platform/catalog";

type OrgInput = { organizationId: string; name: string; role: "org_admin" | "property_manager" | "viewer"; enabledSectors: PropertySector[]; memberSectors: PropertySector[]; sectorLimit: number };
// Par défaut, la personne a le droit d'ouvrir tous les secteurs ouverts de l'organisation.
const org = (overrides: Partial<OrgInput> = {}): OrgInput => {
  const enabledSectors = overrides.enabledSectors ?? [];
  return { organizationId: "a".repeat(24), name: "Gestion Marie", role: "org_admin", sectorLimit: 1, memberSectors: enabledSectors, ...overrides, enabledSectors };
};

test("le résidentiel d'origine n'utilise ni organisation ni place de secteur", () => {
  assert.deepEqual(decidePropertyEntry("residential", []), { action: "open_original_residential" });
  assert.deepEqual(decidePropertyEntry("residential", [org({ enabledSectors: ["commercial"] })]), { action: "open_original_residential" });
});

test("sans organisation, un autre secteur demande d'en créer une", () => {
  assert.deepEqual(decidePropertyEntry("commercial", []), { action: "create_organization" });
});

test("un secteur déjà ouvert et compris dans l'abonnement s'ouvre directement", () => {
  assert.deepEqual(decidePropertyEntry("commercial", [org({ enabledSectors: ["commercial"] })]), { action: "open_sector", organizationId: "a".repeat(24) });
  // Même un membre sans droit d'administration peut entrer dans un secteur déjà ouvert.
  assert.equal(decidePropertyEntry("commercial", [org({ role: "viewer", enabledSectors: ["commercial"] })]).action, "open_sector");
});

test("un secteur ouvert que cette personne n'a pas le droit d'ouvrir n'est pas une porte d'entrée", () => {
  const decision = decidePropertyEntry("commercial", [org({ role: "viewer", enabledSectors: ["commercial"], memberSectors: [], sectorLimit: 8 })]);
  assert.deepEqual(decision, { action: "blocked", reason: "not_organization_admin" });
});

test("un secteur ouvert mais au-delà de la limite après rétrogradation est refusé, pas rouvert", () => {
  const decision = decidePropertyEntry("industrial", [org({ enabledSectors: ["commercial", "industrial"], sectorLimit: 1 })]);
  assert.deepEqual(decision, { action: "blocked", reason: "plan_limit" });
});

test("ajouter un secteur exige d'être administrateur et d'avoir de la place dans l'abonnement", () => {
  assert.equal(decidePropertyEntry("industrial", [org({ enabledSectors: ["commercial"], sectorLimit: 8 })]).action, "add_sector");
  assert.deepEqual(decidePropertyEntry("industrial", [org({ enabledSectors: ["commercial"], sectorLimit: 1 })]), { action: "blocked", reason: "plan_limit" });
  assert.deepEqual(decidePropertyEntry("industrial", [org({ role: "viewer", enabledSectors: ["commercial"], sectorLimit: 8 })]), { action: "blocked", reason: "not_organization_admin" });
});

test("avec plusieurs organisations, seules celles où l'on administre et où il reste de la place sont proposées", () => {
  const full = org({ organizationId: "b".repeat(24), name: "Pleine", enabledSectors: ["commercial"], sectorLimit: 1 });
  const free = org({ organizationId: "c".repeat(24), name: "Libre", enabledSectors: ["commercial"], sectorLimit: 3 });
  const readOnly = org({ organizationId: "d".repeat(24), name: "Lecture", role: "viewer", sectorLimit: 8 });
  const decision = decidePropertyEntry("industrial", [full, readOnly, free]);
  assert.equal(decision.action, "add_sector");
  if (decision.action === "add_sector") {
    assert.equal(decision.organizationId, "c".repeat(24));
    assert.deepEqual(decision.candidates, [{ organizationId: "c".repeat(24), name: "Libre" }]);
  }
});

// Étape 7 : le moteur résidentiel allumé change la porte d'entrée du résidentiel ; éteint, rien ne change.
test("moteur résidentiel éteint (par défaut) : le résidentiel passe toujours par le formulaire d'origine", () => {
  const owner = org({ enabledSectors: ["residential"], memberSectors: ["residential"] });
  assert.deepEqual(decidePropertyEntry("residential", [owner]), { action: "open_original_residential" });
  assert.deepEqual(decidePropertyEntry("residential", [owner], {}), { action: "open_original_residential" });
  assert.deepEqual(decidePropertyEntry("residential", [owner], { residentialEngine: false }), { action: "open_original_residential" });
});

test("moteur résidentiel allumé : le résidentiel ouvre le secteur de l'organisation, sans place de secteur", () => {
  const owner = org({ enabledSectors: ["residential"], memberSectors: ["residential"], sectorLimit: 1 });
  assert.deepEqual(decidePropertyEntry("residential", [owner], { residentialEngine: true }), { action: "open_sector", organizationId: "a".repeat(24) });
  // Même quand le plan est plein de secteurs : le résidentiel ne compte pas.
  const full = org({ enabledSectors: ["residential", "commercial"], memberSectors: ["residential", "commercial"], sectorLimit: 1 });
  assert.equal(decidePropertyEntry("residential", [full], { residentialEngine: true }).action, "open_sector");
});

test("moteur allumé : on retombe sur le formulaire d'origine quand le secteur n'est pas utilisable", () => {
  const options = { residentialEngine: true };
  assert.deepEqual(decidePropertyEntry("residential", [], options), { action: "open_original_residential" });
  assert.deepEqual(decidePropertyEntry("residential", [org({ enabledSectors: ["commercial"], memberSectors: ["commercial"] })], options), { action: "open_original_residential" });
  // Le secteur existe mais cette personne n'y a pas accès.
  assert.deepEqual(decidePropertyEntry("residential", [org({ enabledSectors: ["residential"], memberSectors: [] })], options), { action: "open_original_residential" });
  // Un lecteur ne peut pas ajouter de propriétés : le secteur ne lui sert à rien comme porte d'entrée.
  assert.deepEqual(decidePropertyEntry("residential", [org({ role: "viewer", enabledSectors: ["residential"], memberSectors: ["residential"] })], options), { action: "open_original_residential" });
});

test("moteur allumé : avec plusieurs organisations, l'administrateur passe avant les autres", () => {
  const options = { residentialEngine: true };
  const member = org({ organizationId: "b".repeat(24), name: "Autre", role: "property_manager", enabledSectors: ["residential"], memberSectors: ["residential"] });
  const admin = org({ organizationId: "c".repeat(24), name: "À moi", enabledSectors: ["residential"], memberSectors: ["residential"] });
  assert.deepEqual(decidePropertyEntry("residential", [member, admin], options), { action: "open_sector", organizationId: "c".repeat(24) });
  assert.deepEqual(decidePropertyEntry("residential", [member], options), { action: "open_sector", organizationId: "b".repeat(24) });
});

test("moteur allumé : les autres secteurs se décident comme avant", () => {
  const owner = org({ enabledSectors: ["residential", "commercial"], memberSectors: ["residential", "commercial"], sectorLimit: 1 });
  assert.deepEqual(decidePropertyEntry("commercial", [owner], { residentialEngine: true }), decidePropertyEntry("commercial", [owner]));
  assert.deepEqual(decidePropertyEntry("industrial", [owner], { residentialEngine: true }), decidePropertyEntry("industrial", [owner]));
});
