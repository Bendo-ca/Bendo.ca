import assert from "node:assert/strict";
import test from "node:test";
import { MODULE_CATALOG, PROPERTY_SECTORS } from "@/lib/platform/catalog";
import { checkSectorsToAdd, coreModuleIds, entitlementsForSectors } from "@/lib/platform/workspace-plan";

test("les modules communs ne contiennent aucun module propre à un secteur", () => {
  const core = coreModuleIds();
  assert.equal(core.length, 10);
  for (const id of core) {
    const definition = MODULE_CATALOG.find((module) => module.id === id)!;
    assert.equal(definition.sectors.length, PROPERTY_SECTORS.length);
  }
  assert.ok(!core.includes("commercial_leasing"));
  assert.ok(!core.includes("residential_operations"));
});

test("chaque secteur ouvert reçoit son module, et l'hôtellerie reste étiquetée expérimentale", () => {
  const entries = entitlementsForSectors(["commercial", "hospitality"]);
  assert.equal(entries.find((entry) => entry.moduleId === "commercial_leasing")?.source, "manual");
  assert.equal(entries.find((entry) => entry.moduleId === "hospitality_operations")?.source, "experimental");
  assert.equal(entries.filter((entry) => entry.source === "experimental").length, 1);
  assert.ok(!entries.some((entry) => entry.moduleId === "residential_operations"));
  assert.equal(new Set(entries.map((entry) => entry.moduleId)).size, entries.length);
});

test("l'abonnement de base n'ouvre qu'un secteur, plus les places achetées", () => {
  assert.deepEqual(checkSectorsToAdd("essential", [], ["commercial"]), { ok: true });
  assert.deepEqual(checkSectorsToAdd("essential", [], ["commercial", "industrial"]), { ok: false, reason: "sector_not_in_plan" });
  // Le résidentiel est inclus d'office : il ne prend pas la place du secteur de base.
  assert.deepEqual(checkSectorsToAdd("essential", ["residential"], ["commercial"]), { ok: true });
  assert.deepEqual(checkSectorsToAdd("essential", ["residential", "commercial"], ["industrial"]), { ok: false, reason: "sector_not_in_plan" });
  assert.deepEqual(checkSectorsToAdd("essential", ["residential", "commercial"], ["industrial"], 1), { ok: true });
  assert.deepEqual(checkSectorsToAdd("essential", [], ["residential", "commercial"]), { ok: true });
  assert.deepEqual(checkSectorsToAdd("professional", ["residential"], ["commercial", "industrial", "self_storage"]), { ok: true });
});

test("on ne peut pas rouvrir un secteur déjà ouvert ni en ouvrir zéro", () => {
  assert.deepEqual(checkSectorsToAdd("professional", ["commercial"], ["commercial"]), { ok: false, reason: "already_enabled" });
  assert.deepEqual(checkSectorsToAdd("professional", [], []), { ok: false, reason: "no_sector" });
});

test("un abonnement inconnu n'ouvre rien", () => {
  assert.deepEqual(checkSectorsToAdd("platinum" as never, [], ["commercial"]), { ok: false, reason: "sector_not_in_plan" });
});
