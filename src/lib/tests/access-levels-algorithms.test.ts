import test from "node:test";
import assert from "node:assert/strict";
import { createAccessProfile } from "../permissions-manager";
import {
  STAFF_ROLES,
  platformRole,
  canManagePlatformPlans,
} from "../platform/hq-access";
import { ORG_ROLES, roleAllows } from "../platform/access";
import { parseMemberInput, canRemoveMember } from "../platform/members";
import {
  PROPERTY_ROLES,
  propertyGrantKey,
  isPropertyRole,
} from "../platform/property-grants";

test("customer permissions cannot authorize platform actions", () => {
  for (const role of [
    ...ORG_ROLES,
    ...PROPERTY_ROLES,
    "custom",
    "platform_owner",
    ...STAFF_ROLES,
  ]) {
    const user = {
      ...createAccessProfile(role, [
        "role_management",
        "system_settings",
        "user_management",
        "public_site_management",
      ]),
      id: "x",
      isActive: true,
    };
    assert.equal(user.isAdmin, false);
    assert.ok(!user.permissions.includes("role_management"));
    assert.equal(platformRole(user, "x", '{"x":"finance_admin"}'), null);
    assert.equal(canManagePlatformPlans(user, "x"), false);
  }
});

test("staff enrollment never grants owner privileges", () => {
  const user = { ...createAccessProfile("admin"), id: "s", isActive: true };
  for (const role of STAFF_ROLES) {
    assert.equal(
      platformRole(user, "owner", JSON.stringify({ s: role })),
      role,
    );
    assert.equal(canManagePlatformPlans(user, "owner"), false);
  }
  for (const cfg of [
    "{}",
    "bad",
    '{"s":"platform_owner"}',
    '{"s":"org_admin"}',
  ])
    assert.equal(platformRole(user, "owner", cfg), null);
});

test("organization owner is protected from team editing", () => {
  for (const role of [
    "org_owner",
    "platform_owner",
    ...STAFF_ROLES,
    "tenant",
    "contractor",
    "maintenance_technician",
    "owner_investor",
  ])
    assert.equal(
      parseMemberInput({ role, email: "a@example.com" }, ["residential"]).ok,
      false,
    );
  assert.equal(
    canRemoveMember(
      [{ userId: "a", role: "org_owner", isActive: true }],
      "a",
      "b",
    ).ok,
    false,
  );
  assert.ok(roleAllows("org_owner", "admin", "write"));
  assert.equal(roleAllows("employee", "admin", "read"), false);
});

test("property grants require exact organization, property and account", () => {
  const a = "a".repeat(24),
    b = "b".repeat(24),
    c = "c".repeat(24);
  const key = propertyGrantKey(a, b, "u");
  assert.ok(key);
  for (const other of [
    propertyGrantKey(c, b, "u"),
    propertyGrantKey(a, c, "u"),
    propertyGrantKey(a, b, "v"),
  ])
    assert.notEqual(key, other);
  assert.equal(propertyGrantKey(a, "", "u"), null);
  for (const role of ["admin", "org_admin", "platform_owner", ...STAFF_ROLES])
    assert.equal(isPropertyRole(role), false);
  for (const role of PROPERTY_ROLES) assert.ok(isPropertyRole(role));
});
