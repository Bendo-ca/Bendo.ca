import assert from "node:assert/strict";
import test from "node:test";
import { createAccessProfile } from "../permissions-manager";
import { canManagePlatformPlans, isHqOwner } from "../platform/hq-access";

const account = (role: string, id = "owner-a") => ({
  ...createAccessProfile(role),
  id,
  isActive: true,
});

test("HQ requires an explicitly enrolled active platform admin", () => {
  const admin = account("admin");
  for (const ids of [
    undefined,
    "",
    "*",
    "owner-ab",
    "owner-a,",
    "owner-a, *",
  ]) {
    assert.equal(isHqOwner(admin, ids), false);
  }
  assert.ok(isHqOwner(admin, "owner-b, owner-a"));
  assert.ok(isHqOwner(account("admin", "owner-b"), "owner-b, owner-a"));
  assert.equal(isHqOwner({ ...admin, isActive: false }, "owner-a"), false);
});

test("customer roles and legacy aliases cannot acquire HQ or platform plan access", () => {
  for (const role of [
    "org_admin",
    "manager",
    "tenant",
    "owner",
    "super_admin",
    "administrator",
    "property administrator",
    "property_administrator",
    "custom",
  ]) {
    const user = account(role);
    assert.equal(isHqOwner(user, "owner-a"), false);
    for (const ids of [undefined, "owner-a"])
      assert.equal(canManagePlatformPlans(user, ids), false);
  }
});

test("property administrator aliases stay owner scoped", () => {
  for (const role of ["property administrator", "PROPERTY_ADMINISTRATOR"]) {
    const user = account(role);
    assert.equal(user.isAdmin, false);
    assert.equal(user.isManager, true);
    assert.equal(user.permissions.includes("system_settings"), false);
  }
});

test("enrollment restricts existing platform plan controls, including empty configuration", () => {
  const admin = account("admin");
  assert.equal(canManagePlatformPlans(admin, undefined), false);
  assert.ok(canManagePlatformPlans(admin, "owner-a"));
  assert.equal(canManagePlatformPlans(admin, ""), false);
  assert.equal(canManagePlatformPlans(admin, "owner-b"), false);
  assert.equal(
    canManagePlatformPlans({ ...admin, isActive: false }, "owner-a"),
    false,
  );
});
