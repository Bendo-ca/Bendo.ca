import assert from "node:assert/strict";
import test from "node:test";
import { addShortcut } from "../portfolio/add-shortcut";

test("un seul secteur avec des données : le raccourci mène directement à son onglet, formulaire ouvert", () => {
  assert.deepEqual(addShortcut("occupants", null, [{ sector: "senior_living" }]), { sector: "senior_living", href: "/dashboard/sectors/senior_living?tab=parties&new=1" });
  assert.equal(addShortcut("inspections", null, [{ sector: "commercial" }])?.href, "/dashboard/sectors/commercial?tab=records&kind=inspection&new=1");
  assert.equal(addShortcut("maintenance", null, [{ sector: "industrial" }])?.href, "/dashboard/sectors/industrial?tab=records&kind=work_order&new=1");
  assert.equal(addShortcut("documents", null, [{ sector: "self_storage" }])?.href, "/dashboard/sectors/self_storage?tab=records&kind=document&new=1");
  assert.equal(addShortcut("charges", null, [{ sector: "hospitality" }])?.href, "/dashboard/sectors/hospitality?tab=charges&new=1");
  assert.equal(addShortcut("agreements", null, [{ sector: "student_housing" }])?.href, "/dashboard/sectors/student_housing?tab=agreements&new=1");
});

test("le filtre de secteur choisi décide, même quand plusieurs secteurs ont des données", () => {
  const many = [{ sector: "commercial" as const }, { sector: "industrial" as const }];
  assert.equal(addShortcut("occupants", "industrial", many)?.href, "/dashboard/sectors/industrial?tab=parties&new=1");
});

test("plusieurs secteurs sans filtre, ou aucune donnée : on renvoie au choix des secteurs", () => {
  const many = [{ sector: "commercial" as const }, { sector: "industrial" as const }];
  assert.deepEqual(addShortcut("occupants", null, many), { sector: null, href: "/dashboard/sectors" });
  assert.deepEqual(addShortcut("occupants", null, []), { sector: null, href: "/dashboard/sectors" });
});

test("pas de raccourci pour le résidentiel, ni pour les propriétés et les candidatures", () => {
  assert.equal(addShortcut("occupants", "residential", []), null);
  assert.equal(addShortcut("charges", null, [{ sector: "residential" }]), null);
  assert.equal(addShortcut("properties", null, [{ sector: "commercial" }]), null);
  assert.equal(addShortcut("applications", null, [{ sector: "commercial" }]), null);
});
