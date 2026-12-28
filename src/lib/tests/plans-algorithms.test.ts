import assert from "node:assert/strict";
import test from "node:test";
import { PROPERTY_SECTORS } from "@/lib/platform/catalog";
import { canAddSector, featureLevel, maxSectorsFor, planAllows, sectorWithinPlan } from "@/lib/platform/plans";

test("le plan Essentiel inclut un secteur, plus ceux qui sont achetés", () => {
  assert.equal(maxSectorsFor("essential"), 1);
  assert.equal(maxSectorsFor("essential", 2), 3);
  assert.equal(maxSectorsFor("essential", 99), 8);
  assert.equal(maxSectorsFor("essential", -3), 1);
  assert.equal(maxSectorsFor("essential", 1.5), 1);
});

test("les plans Professionnel et Entreprise ouvrent tous les secteurs ; un plan inconnu n'en ouvre aucun", () => {
  assert.equal(maxSectorsFor("professional"), PROPERTY_SECTORS.length);
  assert.equal(maxSectorsFor("enterprise"), PROPERTY_SECTORS.length);
  assert.equal(maxSectorsFor("gratuit"), 0);
  assert.equal(maxSectorsFor(undefined), 0);
});

test("le tableau des fonctions suit la grille des abonnements", () => {
  assert.equal(featureLevel("essential", "accounting"), "basic");
  assert.equal(featureLevel("professional", "accounting"), "standard");
  assert.equal(featureLevel("enterprise", "accounting"), "advanced");
  assert.equal(planAllows("essential", "ai"), false);
  assert.equal(planAllows("professional", "ai", "standard"), true);
  assert.equal(planAllows("professional", "ai", "advanced"), false);
  assert.equal(planAllows("enterprise", "developer_api"), true);
  assert.equal(planAllows("professional", "multi_entity_consolidation"), false);
  assert.equal(planAllows("inconnu", "accounting"), false);
});

test("ajouter un secteur respecte la limite du plan ; un secteur déjà actif reste ajoutable", () => {
  assert.equal(canAddSector("essential", 0, ["residential"], "commercial"), false);
  assert.equal(canAddSector("essential", 1, ["residential"], "commercial"), true);
  assert.equal(canAddSector("essential", 0, ["residential"], "residential"), true);
  assert.equal(canAddSector("professional", 0, ["residential", "commercial"], "industrial"), true);
});

test("après une rétrogradation, seuls les premiers secteurs activés restent utilisables", () => {
  const enabled = ["residential", "commercial", "industrial"] as const;
  assert.equal(sectorWithinPlan("essential", 0, enabled, "residential"), true);
  assert.equal(sectorWithinPlan("essential", 0, enabled, "commercial"), false);
  assert.equal(sectorWithinPlan("essential", 1, enabled, "commercial"), true);
  assert.equal(sectorWithinPlan("essential", 1, enabled, "industrial"), false);
  assert.equal(sectorWithinPlan("professional", 0, enabled, "industrial"), true);
  assert.equal(sectorWithinPlan("professional", 0, enabled, "hospitality"), false);
});
