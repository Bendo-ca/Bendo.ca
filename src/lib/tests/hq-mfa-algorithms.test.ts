import assert from "node:assert/strict";
import test from "node:test";
import { createOTP } from "@better-auth/utils/otp";
import { matchesCode, ownerSecret, sessionProof } from "../platform/hq-mfa";
import { requiresPlatformOwner } from "../platform/hq-access";

const key = "synthetic_test_only_1234567890123456";
test("MFA rejects unprovisioned, duplicate and malformed secrets", () => {
  for (const value of [
    undefined,
    "",
    "{}",
    "[]",
    "{",
    JSON.stringify({ a: "weak" }),
    JSON.stringify({ a: key, b: key }),
  ]) {
    assert.equal(ownerSecret("a", value), null);
  }
  assert.equal(ownerSecret("a", JSON.stringify({ a: key })), key);
});
test("owner proof cannot transfer across session, account or key rotation", () => {
  const expected = sessionProof(key, "a", "s1");
  assert.notEqual(expected, sessionProof(key, "a", "s2"));
  assert.notEqual(expected, sessionProof(key, "b", "s1"));
  assert.notEqual(expected, sessionProof(key + "2", "a", "s1"));
});
test("six digit authenticator code is valid only in its step", async () => {
  const code = await createOTP(key).hotp(1234);
  assert.ok(await matchesCode(key, code, 1234));
  assert.equal(await matchesCode(key, code, 1235), false);
  assert.equal(await matchesCode(key, code + "0", 1234), false);
});
test("legacy internal surfaces require a platform owner while ordinary operations remain scoped", () => {
  for (const path of [
    "/api/admin/users/actions",
    "/api/public-site",
    "/api/backups/restore",
    "/api/audit/export",
    "/api/roles",
    "/api/sprints/tickets",
  ])
    assert.ok(requiresPlatformOwner(path));
  assert.ok(requiresPlatformOwner("/api/settings", ["system_settings"]));
  assert.equal(
    requiresPlatformOwner("/api/tenant/payments", ["payment_view"]),
    false,
  );
  assert.equal(requiresPlatformOwner("/api/workspace"), false);
});
