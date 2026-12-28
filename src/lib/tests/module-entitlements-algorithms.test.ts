import assert from "node:assert/strict";
import test from "node:test";
import { activeEntitlementFor, canAccessModule } from "@/lib/platform/entitlements";

const base = {
  moduleId: "residential_operations" as const,
  sector: "residential" as const,
  organizationEnabledSectors: ["residential"] as const,
  organizationEnabledModules: ["residential_operations"] as const,
  countrySupported: true,
  userAuthorized: true,
  experimentalAccess: false,
};

test("an entitled and authorized residential module is available", () => {
  assert.equal(canAccessModule(base), true);
});

test("module access fails closed when any organization, country, or user gate fails", () => {
  assert.equal(canAccessModule({ ...base, organizationEnabledSectors: [] }), false);
  assert.equal(canAccessModule({ ...base, organizationEnabledModules: [] }), false);
  assert.equal(canAccessModule({ ...base, countrySupported: false }), false);
  assert.equal(canAccessModule({ ...base, userAuthorized: false }), false);
});

test("experimental sector modules require explicit experimental access", () => {
  // L'hôtellerie reste étiquetée « expérimentale » : elle ne s'ouvre qu'avec un accès expérimental explicite.
  const hospitality = { ...base, moduleId: "hospitality_operations" as const, sector: "hospitality" as const, organizationEnabledSectors: ["hospitality"] as const, organizationEnabledModules: ["hospitality_operations"] as const };
  assert.equal(canAccessModule(hospitality), false);
  assert.equal(canAccessModule({ ...hospitality, experimentalAccess: true }), true);
  // Un secteur réalisé et testé n'a plus besoin de cet accès.
  const commercial = { ...base, moduleId: "commercial_leasing" as const, sector: "commercial" as const, organizationEnabledSectors: ["commercial"] as const, organizationEnabledModules: ["commercial_leasing"] as const };
  assert.equal(canAccessModule(commercial), true);
});

test("a module cannot be used under an unrelated sector", () => {
  assert.equal(canAccessModule({ ...base, sector: "commercial", organizationEnabledSectors: ["commercial"] }), false);
});

test("an entitlement expires strictly at its expiry time and disabled records fail closed", () => {
  const now = new Date("2026-12-22T12:00:00.000Z");
  assert.equal(activeEntitlementFor([{ moduleId: "residential_operations", source: "manual", enabled: true, expiresAt: now }], "residential_operations", now), null);
  assert.equal(activeEntitlementFor([{ moduleId: "residential_operations", source: "manual", enabled: false }], "residential_operations", now), null);
  assert.equal(activeEntitlementFor([{ moduleId: "residential_operations", source: "manual", enabled: true, expiresAt: new Date("2026-12-23T12:00:00.000Z") }], "residential_operations", now)?.moduleId, "residential_operations");
});
