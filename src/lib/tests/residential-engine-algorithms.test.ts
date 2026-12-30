import assert from "node:assert/strict";
import test from "node:test";
import { entitlementsForSectors } from "@/lib/platform/workspace-plan";
import {
  autoOrganizationIdFor,
  eligibleForOwnerOrganization,
  ownerOrganizationName,
  planOwnerOrganization,
} from "@/lib/platform/owner-organization";
import { residentialEngineEnabled } from "@/lib/platform/residential-engine";
import { RESIDENTIAL_TERMS } from "@/lib/portfolio/model";
import { SECTOR_NAMES, getSectorProfile } from "@/lib/sectors/profiles";
import { residentialProfile } from "@/lib/sectors/profiles/residential";
import { validateFields } from "@/lib/sectors/validation";

function withFlag<T>(value: string | undefined, run: () => T): T {
  const before = process.env.RESIDENTIAL_ENGINE_ENABLED;
  if (value === undefined) delete process.env.RESIDENTIAL_ENGINE_ENABLED;
  else process.env.RESIDENTIAL_ENGINE_ENABLED = value;
  try {
    return run();
  } finally {
    if (before === undefined) delete process.env.RESIDENTIAL_ENGINE_ENABLED;
    else process.env.RESIDENTIAL_ENGINE_ENABLED = before;
  }
}

test("l'interrupteur du moteur résidentiel est éteint par défaut et ne s'allume que sur une valeur claire", () => {
  assert.equal(withFlag(undefined, residentialEngineEnabled), false);
  for (const value of ["", "0", "false", "non", "off", "peut-être", "2"]) assert.equal(withFlag(value, residentialEngineEnabled), false, value);
  for (const value of ["1", "true", "TRUE", " yes ", "on", "Oui"]) assert.equal(withFlag(value, residentialEngineEnabled), true, value);
});

test("le profil résidentiel n'existe pour le moteur que si l'interrupteur est allumé", () => {
  assert.equal(withFlag(undefined, () => getSectorProfile("residential")), undefined);
  assert.equal(withFlag("false", () => getSectorProfile("residential")), undefined);
  assert.equal(withFlag("true", () => getSectorProfile("residential")), residentialProfile);
  // Les autres secteurs ne dépendent pas de l'interrupteur.
  assert.equal(withFlag(undefined, () => getSectorProfile("commercial"))?.sector, "commercial");
  assert.equal(withFlag("true", () => getSectorProfile("commercial"))?.sector, "commercial");
});

test("le vocabulaire du portefeuille est celui du profil, interrupteur éteint ou allumé", () => {
  assert.equal(RESIDENTIAL_TERMS, residentialProfile.terms);
  assert.deepEqual(SECTOR_NAMES.residential, { fr: "Résidentiel", en: "Residential" });
});

test("les statuts de bail gardent les identifiants du résidentiel d'origine pour une copie sans traduction", () => {
  assert.deepEqual(residentialProfile.agreementStatuses.map((status) => status.id), ["draft", "pending_signature", "active", "expired", "terminated", "renewed"]);
  assert.deepEqual(residentialProfile.agreementStatuses.filter((status) => status.occupying).map((status) => status.id), ["active"]);
  assert.equal(residentialProfile.agreementRequiresEnd, false, "un bail peut être à durée indéterminée");
});

test("aucun frais encadré par la loi n'est offert avant une révision juridique", () => {
  const kinds = residentialProfile.chargeKinds.map((kind) => kind.id);
  for (const forbidden of ["security_deposit", "late_fee", "application_fee", "pet_deposit", "move_in_fee"]) assert.ok(!kinds.includes(forbidden), forbidden);
  assert.ok(kinds.includes("rent"));
  const agreementKeys = residentialProfile.agreementFields.map((field) => field.key);
  for (const key of agreementKeys) assert.ok(!/deposit|late|escalat|increase/i.test(key), key);
});

test("les types de logements suivent la convention québécoise et sont tous distincts", () => {
  const ids = residentialProfile.spaceTypes.map((type) => type.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["studio", "three_and_half", "four_and_half", "room"]) assert.ok(ids.includes(id), id);
  const labels = residentialProfile.spaceTypes.map((type) => type.label.fr);
  assert.ok(labels.includes("3 ½") && labels.includes("4 ½"));
});

test("les champs du profil résidentiel valident les bornes", () => {
  assert.equal(validateFields(residentialProfile.agreementFields, { paymentDay: 15 }, { partial: true }).ok, true);
  assert.equal(validateFields(residentialProfile.agreementFields, { paymentDay: 32 }, { partial: true }).ok, false);
  assert.equal(validateFields(residentialProfile.spaceFields, { bedrooms: -1 }, { partial: true }).ok, false);
  assert.equal(validateFields(residentialProfile.partyFields, { preferredLanguage: "klingon" }, { partial: true }).ok, false);
});

test("le résidentiel ouvre son module d'exploitation et les modules communs", () => {
  const ids = entitlementsForSectors(["residential"]).map((entry) => entry.moduleId);
  assert.ok(ids.includes("residential_operations"));
  assert.ok(ids.length > 1);
});

const A = "user-a";
const B = "user-b";
const org = (organizationId: string, createdAtMs: number, enabledSectors: string[]) => ({ organizationId, createdAtMs, enabledSectors });

test("l'identifiant de l'organisation automatique est stable, valide et propre à chaque compte", () => {
  const id = autoOrganizationIdFor(A);
  assert.match(id, /^[a-f0-9]{24}$/);
  assert.equal(autoOrganizationIdFor(A), id);
  assert.notEqual(autoOrganizationIdFor(B), id);
});

test("seuls les propriétaires actifs reçoivent une organisation", () => {
  assert.equal(eligibleForOwnerOrganization({ isManager: true }), true);
  assert.equal(eligibleForOwnerOrganization({ isManager: true, isActive: true }), true);
  assert.equal(eligibleForOwnerOrganization({ isManager: true, isAdmin: true }), false);
  assert.equal(eligibleForOwnerOrganization({ isManager: true, isActive: false }), false);
  assert.equal(eligibleForOwnerOrganization({ isManager: false }), false);
  assert.equal(eligibleForOwnerOrganization({}), false);
});

test("un propriétaire sans organisation en reçoit une, à l'identifiant calculé", () => {
  assert.deepEqual(planOwnerOrganization(A, []), { action: "create", organizationId: autoOrganizationIdFor(A) });
});

test("un propriétaire qui a déjà une organisation la garde et le résidentiel s'y ajoute", () => {
  assert.deepEqual(planOwnerOrganization(A, [org("o2", 200, ["commercial"]), org("o1", 100, ["industrial"])]), { action: "add_residential", organizationId: "o1" });
  const auto = autoOrganizationIdFor(A);
  assert.deepEqual(planOwnerOrganization(A, [org("o1", 100, ["commercial"]), org(auto, 300, ["commercial"])]), { action: "add_residential", organizationId: auto });
});

test("rien à faire quand le résidentiel est déjà ouvert : l'appel est idempotent", () => {
  assert.deepEqual(planOwnerOrganization(A, [org("o1", 100, ["commercial"]), org("o2", 200, ["residential", "industrial"])]), { action: "none", organizationId: "o2" });
  assert.deepEqual(planOwnerOrganization(A, [org(autoOrganizationIdFor(A), 1, ["residential"])]), { action: "none", organizationId: autoOrganizationIdFor(A) });
});

test("le nom de l'organisation automatique est lisible, borné et jamais vide", () => {
  assert.equal(ownerOrganizationName({ firstName: "Marie", lastName: " Tremblay " }), "Portefeuille de Marie Tremblay");
  assert.equal(ownerOrganizationName({ firstName: "", lastName: "", email: "marie.t@example.com" }), "Portefeuille de marie.t");
  assert.equal(ownerOrganizationName({}), "Mon portefeuille");
  assert.equal(ownerOrganizationName({ firstName: "x" }), "Mon portefeuille");
  assert.ok(ownerOrganizationName({ firstName: "A".repeat(500), lastName: "B" }).length <= 160);
});
