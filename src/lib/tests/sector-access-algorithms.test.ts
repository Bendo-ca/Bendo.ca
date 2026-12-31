import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCESS_AREAS,
  AREA_CORE_MODULE,
  ORG_ROLES,
  SECTOR_MODULE,
  decideSectorAccess,
  normalizeOrgRole,
  propertyAllowed,
  propertyScopeFor,
  roleAllows,
  type SectorAccessInput,
} from "@/lib/platform/access";
import { MODULE_CATALOG, PROPERTY_SECTORS } from "@/lib/platform/catalog";

const core = MODULE_CATALOG.filter((module) => module.sectors.length === PROPERTY_SECTORS.length).map((module) => module.id);

function input(overrides: Partial<SectorAccessInput> = {}): SectorAccessInput {
  return {
    sector: "residential",
    area: "assets",
    level: "read",
    organization: {
      status: "active",
      countryCode: "CA",
      enabledSectors: ["residential"],
      enabledModules: [...core, "residential_operations"],
      plan: "essential",
      extraSectorSlots: 0,
    },
    member: { isActive: true, role: "org_admin", allowedSectors: ["residential"] },
    entitledModules: [...core, "residential_operations"],
    ...overrides,
  };
}

test("une personne autorisée, abonnée et bien placée obtient l'accès", () => {
  const decision = decideSectorAccess(input());
  assert.equal(decision.allowed, true);
});

test("chaque porte fermée refuse avec sa propre raison", () => {
  const reason = (overrides: Partial<SectorAccessInput>) => {
    const decision = decideSectorAccess(input(overrides));
    return decision.allowed ? "allowed" : decision.reason;
  };
  assert.equal(reason({ member: null }), "not_member");
  assert.equal(reason({ organization: null }), "not_member");
  assert.equal(reason({ member: { isActive: false, role: "org_admin", allowedSectors: ["residential"] } }), "member_inactive");
  assert.equal(reason({ organization: { ...input().organization!, status: "suspended" } }), "organization_inactive");
  assert.equal(reason({ organization: { ...input().organization!, enabledSectors: [] } }), "sector_not_enabled");
  assert.equal(reason({ member: { isActive: true, role: "org_admin", allowedSectors: [] } }), "sector_not_allowed");
  assert.equal(reason({ organization: { ...input().organization!, countryCode: "FR" } }), "country_unsupported");
  assert.equal(reason({ organization: { ...input().organization!, enabledModules: [] } }), "module_not_enabled");
  assert.equal(reason({ entitledModules: [] }), "module_not_entitled");
  assert.equal(reason({ member: { isActive: true, role: "maintenance_technician", allowedSectors: ["residential"] }, area: "finance" }), "role_forbidden");
});

test("le résidentiel, inclus d'office, ne prend pas la place du premier secteur acheté", () => {
  const withResidential = {
    sector: "commercial" as const,
    organization: {
      ...input().organization!,
      enabledSectors: ["residential", "commercial"] as const,
      enabledModules: [...core, "residential_operations", "commercial_leasing"] as never,
    },
    member: { isActive: true, role: "org_admin", allowedSectors: ["residential", "commercial"] as const },
    entitledModules: [...core, "commercial_leasing"] as never,
  };
  assert.equal(decideSectorAccess(input(withResidential)).allowed, true);
});

test("le plan Essentiel ferme un deuxième secteur, le plan Professionnel l'ouvre", () => {
  const two = {
    sector: "industrial" as const,
    organization: {
      ...input().organization!,
      enabledSectors: ["residential", "commercial", "industrial"] as const,
      enabledModules: [...core, "residential_operations", "commercial_leasing", "industrial_operations"] as never,
    },
    member: { isActive: true, role: "org_admin", allowedSectors: ["residential", "commercial", "industrial"] as const },
    entitledModules: [...core, "industrial_operations"] as never,
  };
  const essential = decideSectorAccess(input(two));
  assert.deepEqual(essential, { allowed: false, reason: "sector_not_in_plan" });
  const professional = decideSectorAccess(
    input({ ...two, experimentalAccess: true, organization: { ...two.organization, plan: "professional" } }),
  );
  assert.equal(professional.allowed, true);
});

test("un module encore expérimental reste fermé sans accès expérimental explicite", () => {
  const experimental = MODULE_CATALOG.find((module) => module.availability === "experimental");
  if (!experimental) return; // tous les secteurs sont livrés : plus rien d'expérimental
  const sector = experimental.sectors[0];
  const decision = decideSectorAccess(
    input({
      sector,
      organization: { ...input().organization!, enabledSectors: [sector], enabledModules: [...core, experimental.id], plan: "professional" },
      member: { isActive: true, role: "org_admin", allowedSectors: [sector] },
      entitledModules: [...core, experimental.id],
    }),
  );
  assert.deepEqual(decision, { allowed: false, reason: "module_experimental" });
});

test("un module d'un autre secteur n'ouvre rien : le secteur Commercial exige commercial_leasing", () => {
  const decision = decideSectorAccess(
    input({
      sector: "commercial",
      organization: { ...input().organization!, enabledSectors: ["commercial"], plan: "professional", enabledModules: core as never },
      member: { isActive: true, role: "org_admin", allowedSectors: ["commercial"] },
      entitledModules: [...core, "residential_operations"] as never,
    }),
  );
  assert.deepEqual(decision, { allowed: false, reason: "module_not_enabled" });
});

test("la zone demandée exige son module de base en plus du module du secteur", () => {
  const decision = decideSectorAccess(input({ area: "finance", entitledModules: ["residential_operations"] }));
  assert.deepEqual(decision, { allowed: false, reason: "module_not_entitled" });
  assert.equal(AREA_CORE_MODULE.finance, "financial_management");
  for (const sector of PROPERTY_SECTORS) assert.ok(SECTOR_MODULE[sector]);
});

test("les rôles : lecture, écriture et zones réservées", () => {
  assert.equal(roleAllows("executive", "finance", "read"), true);
  assert.equal(roleAllows("executive", "finance", "write"), false);
  assert.equal(roleAllows("accountant", "finance", "write"), true);
  assert.equal(roleAllows("accountant", "occupancy", "write"), false);
  assert.equal(roleAllows("leasing_agent", "occupancy", "write"), true);
  assert.equal(roleAllows("maintenance_technician", "operations", "write"), true);
  assert.equal(roleAllows("maintenance_technician", "finance", "read"), false);
  assert.equal(roleAllows("viewer", "admin", "read"), false);
  for (const role of ORG_ROLES) {
    if (role !== "org_admin" && role !== "org_owner") assert.equal(roleAllows(role, "admin", "write"), false, `${role} ne gère pas l'organisation`);
  }
  for (const area of ACCESS_AREAS) assert.equal(roleAllows("org_admin", area, "write"), true);
});

test("les rôles système admin et manager deviennent administrateurs ; l'inconnu devient lecture seule", () => {
  assert.equal(normalizeOrgRole("admin"), "org_admin");
  assert.equal(normalizeOrgRole("manager"), "org_admin");
  assert.equal(normalizeOrgRole("accountant"), "accountant");
  assert.equal(normalizeOrgRole("tenant"), "viewer");
  assert.equal(normalizeOrgRole(undefined), "viewer");
});

test("une personne limitée à certains immeubles ne voit que ceux-là", () => {
  assert.equal(propertyScopeFor([]), null);
  assert.equal(propertyScopeFor(undefined), null);
  const scope = propertyScopeFor(["a", "b"]);
  assert.equal(propertyAllowed(scope, "a"), true);
  assert.equal(propertyAllowed(scope, "c"), false);
  assert.equal(propertyAllowed(scope, undefined), false);
  assert.equal(propertyAllowed(null, "c"), true);
});
