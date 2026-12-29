import assert from "node:assert/strict";
import test from "node:test";
import { describeOrganizationPlan, parsePlanUpdate } from "@/lib/platform/plan-admin";

const ID = "a".repeat(24);

test("un changement d'abonnement valide est accepté, avec ou sans places en plus", () => {
  assert.deepEqual(parsePlanUpdate(ID, "professional", undefined), { ok: true, value: { organizationId: ID, plan: "professional" } });
  assert.deepEqual(parsePlanUpdate(ID, "essential", 3), { ok: true, value: { organizationId: ID, plan: "essential", extraSectorSlots: 3 } });
  assert.deepEqual(parsePlanUpdate(ID, "essential", 0), { ok: true, value: { organizationId: ID, plan: "essential", extraSectorSlots: 0 } });
});

test("identifiant, plan et places invalides sont refusés", () => {
  for (const bad of [parsePlanUpdate("pas-un-id", "essential", 0), parsePlanUpdate(ID, "gratuit", 0), parsePlanUpdate(undefined, "essential", 0), parsePlanUpdate(ID, undefined, 0)]) assert.equal(bad.ok, false);
  for (const slots of [-1, 8, 1.5, "2", Number.NaN, Infinity]) assert.equal(parsePlanUpdate(ID, "essential", slots).ok, false, String(slots));
});

test("l'écran montre les secteurs utilisables et ceux fermés par le plan après une rétrogradation", () => {
  const view = describeOrganizationPlan({ _id: ID, name: "Marie", plan: "essential", extraSectorSlots: 1, enabledSectors: ["commercial", "industrial", "self_storage", "residential"] });
  assert.equal(view.sectorLimit, 2);
  // Le résidentiel est inclus d'office : il reste utilisable et ne prend pas la place d'un autre secteur.
  assert.deepEqual(view.usableSectors, ["commercial", "industrial", "residential"]);
  assert.equal(view.enabledSectors.length, 4);
  const pro = describeOrganizationPlan({ _id: ID, name: "Marie", plan: "professional", enabledSectors: ["commercial", "industrial", "residential"] });
  assert.equal(pro.sectorLimit, 8);
  assert.equal(pro.usableSectors.length, 3);
});

test("un plan inconnu retombe sur l'abonnement de base, jamais sur un plan plus large", () => {
  const view = describeOrganizationPlan({ _id: ID, name: "X", plan: "platine", extraSectorSlots: -4, enabledSectors: ["commercial", "industrial"] });
  assert.equal(view.plan, "essential");
  assert.equal(view.extraSectorSlots, 0);
  assert.deepEqual(view.usableSectors, ["commercial"]);
});
