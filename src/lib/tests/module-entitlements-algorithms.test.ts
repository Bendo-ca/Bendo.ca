import assert from "node:assert/strict";
import test from "node:test";
import { canAccessModule } from "@/lib/platform/entitlements";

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
  const commercial = { ...base, moduleId: "commercial_leasing" as const, sector: "commercial" as const, organizationEnabledSectors: ["commercial"] as const, organizationEnabledModules: ["commercial_leasing"] as const };
  assert.equal(canAccessModule(commercial), false);
  assert.equal(canAccessModule({ ...commercial, experimentalAccess: true }), true);
});

test("a module cannot be used under an unrelated sector", () => {
  assert.equal(canAccessModule({ ...base, sector: "commercial", organizationEnabledSectors: ["commercial"] }), false);
});
