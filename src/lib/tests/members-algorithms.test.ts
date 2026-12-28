import assert from "node:assert/strict";
import test from "node:test";
import { canRemoveMember, parseMemberInput } from "@/lib/platform/members";

const sectors = ["commercial", "hospitality"] as const;

test("une invitation valide reprend par défaut tous les secteurs de l'organisation", () => {
  const result = parseMemberInput({ email: " Compta@Example.COM ", role: "accountant" }, sectors);
  assert.ok(result.ok);
  assert.equal(result.value.email, "compta@example.com");
  assert.deepEqual(result.value.sectors, ["commercial", "hospitality"]);
  assert.deepEqual(result.value.assignedPropertyIds, []);
});

test("un rôle inconnu, un courriel invalide ou un secteur non ouvert sont refusés", () => {
  assert.deepEqual(parseMemberInput({ email: "a@example.com", role: "superuser" }, sectors), { ok: false, error: "invalid_role" });
  assert.deepEqual(parseMemberInput({ email: "pas-un-courriel", role: "viewer" }, sectors), { ok: false, error: "invalid_email" });
  assert.deepEqual(parseMemberInput({ email: "a@example.com", role: "viewer", sectors: ["industrial"] }, sectors), { ok: false, error: "sector_not_enabled" });
  assert.deepEqual(parseMemberInput({ email: "a@example.com", role: "viewer", sectors: [] }, sectors), { ok: false, error: "invalid_sectors" });
  assert.deepEqual(parseMemberInput({ email: "a@example.com", role: "viewer", sectors: ["jardin"] }, sectors), { ok: false, error: "invalid_sectors" });
});

test("les immeubles assignés doivent être des identifiants valides, sans doublon", () => {
  const id = "507f1f77bcf86cd799439011";
  const ok = parseMemberInput({ email: "a@example.com", role: "viewer", assignedPropertyIds: [id, id] }, sectors);
  assert.ok(ok.ok);
  assert.deepEqual(ok.value.assignedPropertyIds, [id]);
  assert.deepEqual(parseMemberInput({ email: "a@example.com", role: "viewer", assignedPropertyIds: ["nope"] }, sectors), { ok: false, error: "invalid_properties" });
});

test("on ne retire ni soi-même ni le dernier administrateur", () => {
  const members = [
    { userId: "u1", role: "org_admin", isActive: true },
    { userId: "u2", role: "accountant", isActive: true },
    { userId: "u3", role: "viewer", isActive: false },
  ];
  assert.deepEqual(canRemoveMember(members, "u1", "u1"), { ok: false, reason: "self" });
  assert.deepEqual(canRemoveMember(members, "u1", "u9"), { ok: false, reason: "last_admin" });
  assert.deepEqual(canRemoveMember(members, "u2", "u1"), { ok: true });
  assert.deepEqual(canRemoveMember(members, "u3", "u1"), { ok: false, reason: "not_found" });
  assert.deepEqual(canRemoveMember([...members, { userId: "u4", role: "manager", isActive: true }], "u1", "u4"), { ok: true });
});
