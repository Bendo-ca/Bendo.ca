// Disposable test accounts only. Provision the admin, second user and server MFA settings first.
import assert from "node:assert/strict";
import { createOTP } from "@better-auth/utils/otp";
import { setTimeout as sleep } from "node:timers/promises";
import { client, origin } from "./hq-test-client.mjs";
const {
  HQ_TEST_EMAIL: email,
  HQ_TEST_PASSWORD: password,
  HQ_TEST_KEY: key,
} = process.env;
if (!email?.endsWith("@e2e.example") || !password || !key)
  throw Error("Disposable HQ test account required");
const a = client(),
  b = client();
const signIn = "/api/auth/sign-in/email",
  verify = "/api/hq/verify",
  list = "/api/admin/organizations";
const form = (code) => new URLSearchParams({ code, callbackUrl: "/hq" });
if (!process.env.HQ_TEST_STAFF) {
  assert.equal((await a(verify, form("000000"))).status, 401);
  for (const request of [a, b]) {
    assert.equal((await request(signIn, { email, password })).status, 200);
    assert.equal((await request(list)).status, 401);
  }
  console.log("Password-only sessions blocked");
  assert.equal(
    (await a(verify, form("000000"), "https://other.invalid")).status,
    403,
  );
  assert.match((await a(verify, form("wrong"))).location, /error=invalid/);
  if (Date.now() % 30000 > 24000) await sleep(31000 - (Date.now() % 30000));
  const code = await createOTP(key).totp();
  const results = await Promise.all([
    a(verify, form(code)),
    b(verify, form(code)),
  ]);
  const winner = results.findIndex((r) => r.location === origin + "/hq");
  assert.notEqual(winner, -1);
  assert.match(results[1 - winner].location, /error=invalid/);
  const ok = [a, b][winner],
    denied = [a, b][1 - winner];
  assert.equal((await ok(list)).status, 200);
  assert.equal((await denied(list)).status, 401);
  assert.equal((await ok("/hq")).status, 200);
  console.log(
    "Single-use MFA, session isolation, admin list and HQ page passed",
  );
  const manager = client(),
    address = "manager-" + Date.now() + "@e2e.example";
  const created = await ok("/api/users", {
    email: address,
    firstName: "Test",
    lastName: "Manager",
    role: "manager",
    password,
  });
  assert.ok(
    [200, 201].includes(created.status),
    "Create disposable manager: " + created.status,
  );
  assert.equal(
    (await manager(signIn, { email: address, password })).status,
    200,
  );
  const workspace = await manager("/api/workspace", {
    action: "create",
    name: "HQ acceptance",
    sectors: ["commercial"],
  });
  const organizationId = workspace.data?.organizationId;
  assert.ok(organizationId, "Manager creates workspace: " + workspace.status);
  for (const path of [
    list,
    "/api/admin/dashboard",
    "/api/public-site",
    "/api/audit",
  ]) {
    assert.equal((await manager(path)).status, 403, path);
  }
  assert.equal((await manager(verify, form("111111"))).status, 403);
  const update = { action: "set-plan", organizationId, plan: "professional" };
  assert.equal((await manager("/api/workspace", update)).status, 403);
  assert.equal(
    (await manager(list + "/" + organizationId, update, origin, "PATCH"))
      .status,
    403,
  );
  assert.equal((await ok("/api/workspace", update)).status, 200);
  assert.equal(
    (
      await ok(
        list + "/" + organizationId,
        { plan: "essential" },
        origin,
        "PATCH",
      )
    ).status,
    200,
  );
  assert.equal(
    (await ok(list)).data.find((org) => org.organizationId === organizationId)
      .plan,
    "essential",
  );
  console.log("Customer access denied, both owner plan changes persisted");
  for (let i = 0; i < 5; i++) await denied(verify, form("wrong"));
  assert.match((await denied(verify, form("wrong"))).location, /error=limited/);
  assert.equal((await ok("/api/auth/sign-out", {})).status, 200);
  assert.equal((await ok(list)).status, 401);
  console.log("Throttling and logout revocation passed");
}
if (process.env.HQ_TEST_STAFF) {
  const cases = "/api/hq/cases";
  let previousStaff;
  const keys = JSON.parse(process.env.HQ_TEST_STAFF);
  for (const role of [
    "platform_admin",
    "finance_admin",
    "support_admin",
    "engineering_admin",
  ]) {
    const staff = client();
    const open = new URLSearchParams({
      role,
      action: "open",
      note: "Acceptance " + role,
    });
    assert.equal(
      (await staff(signIn, { email: role + "@e2e.example", password })).status,
      200,
      role,
    );
    assert.equal((await staff("/hq")).status, 307);
    assert.equal((await staff(cases, open)).status, 403);
    if (Date.now() % 30000 > 26000) await sleep(31000 - (Date.now() % 30000));
    const otp = await createOTP(keys["fixture_" + role]).totp();
    assert.equal((await staff(verify, form(otp))).location, origin + "/hq");
    const view = await staff("/hq");
    assert.equal(view.status, 200, role);
    assert.ok(view.text.includes(role.replaceAll("_", " ")), role);
    assert.equal((await staff(list)).status, 401);
    assert.equal(
      (
        await staff("/api/workspace", {
          action: "set-plan",
          plan: "professional",
        })
      ).status,
      401,
    );
    assert.equal(
      (await staff(cases, open, "https://other.invalid")).status,
      403,
    );
    const opened = await staff(cases, open);
    assert.equal(opened.status, 303);
    const id = new URL(opened.location).hash.slice(6);
    assert.match(id, /^[a-f0-9]{24}$/);
    assert.ok((await staff("/hq")).text.includes("case-" + id));
    const resolve = new URLSearchParams({
      role,
      action: "resolve",
      id,
      note: "Reviewed " + id,
    });
    if (previousStaff) {
      const foreign = new URLSearchParams(resolve);
      foreign.set("role", previousStaff.role);
      assert.equal((await previousStaff.staff(cases, foreign)).status, 409);
    }
    assert.equal((await staff(cases, resolve)).status, 303);
    assert.equal((await staff(cases, resolve)).status, 409);
    assert.ok((await staff("/hq")).text.includes("Reviewed " + id));
    previousStaff = { staff, role };
    console.log(role, "verified and isolated");
  }
  const member = client(),
    participant = client();
  for (const [request, name] of [
    [member, "orgmanager"],
    [participant, "tenant"],
  ]) {
    assert.equal(
      (await request(signIn, { email: name + "@e2e.example", password }))
        .status,
      200,
      name,
    );
  }
  const manager = client();
  assert.equal(
    (await manager(signIn, { email: "manager@e2e.example", password })).status,
    200,
  );
  const workspace = await manager("/api/workspace", {
    action: "create",
    name: "Level acceptance",
    sectors: ["commercial"],
  });
  const organizationId = workspace.data?.organizationId;
  assert.ok(organizationId);
  const update = { action: "set-plan", organizationId, plan: "professional" };
  const sector = "/api/sectors/commercial";
  const ids = [];
  for (const name of ["North", "South"]) {
    const p = await manager(sector + "/properties", { name });
    assert.equal(p.status, 201, "new building");
    ids.push(p.data.id);
    const unit = await manager(sector + "/spaces", {
      propertyId: p.data.id,
      code: "101",
      spaceType: "office",
    });
    assert.equal(unit.status, 201, "suite");
  }
  const [north, south] = ids;
  const second = await manager("/api/workspace", {
    action: "create",
    name: "Other organization",
    sectors: ["commercial"],
  });
  const other = second.data?.organizationId;
  assert.ok(other && other !== organizationId);
  const foreign = await manager(sector + "/properties", {
    name: "Other building",
  });
  assert.equal(foreign.status, 201);
  assert.equal((await manager(sector + "/properties/" + north)).status, 404);
  assert.equal(
    (
      await manager("/api/workspace", {
        action: "select",
        organizationId,
        sector: "commercial",
      })
    ).status,
    200,
  );
  assert.equal(
    (await manager(sector + "/properties/" + foreign.data.id)).status,
    404,
  );
  const membership = {
    action: "add-member",
    organizationId,
    email: "orgmanager@e2e.example",
    sectors: ["commercial"],
  };
  const join = async (role, assignedPropertyIds = []) =>
    manager("/api/workspace", { ...membership, role, assignedPropertyIds });
  assert.equal((await join("org_admin")).status, 201);
  assert.equal((await member(list)).status, 403);
  assert.equal((await member("/api/workspace", update)).status, 403);
  assert.equal((await join("platform_admin")).status, 400);
  const url = "/api/property-access";
  assert.equal(
    (
      await member(
        url,
        {
          organizationId,
          propertyId: foreign.data.id,
          userId: "fixture_tenant",
          role: "tenant",
        },
        origin,
        "PUT",
      )
    ).status,
    403,
  );
  assert.equal((await join("property_manager", [foreign.data.id])).status, 400);
  const grant = (role) =>
    member(
      url,
      { organizationId, propertyId: north, userId: "fixture_tenant", role },
      origin,
      "PUT",
    );
  const read = (propertyId) =>
    participant(
      url + "?" + new URLSearchParams({ organizationId, propertyId }),
    );
  for (const role of [
    "property_owner",
    "maintenance_technician",
    "contractor",
    "tenant",
    "participant",
  ]) {
    assert.equal((await grant(role)).status, 204, role);
    const result = await read(north);
    assert.equal(result.data?.role, role);
    assert.equal(result.data.spaces, role === "property_owner" ? 1 : undefined);
    assert.equal(
      result.data.openWorkOrders,
      ["property_owner", "maintenance_technician"].includes(role)
        ? 0
        : undefined,
    );
    assert.equal((await read(south)).status, 403);
  }
  assert.equal((await grant(null)).status, 204);
  assert.equal((await read(north)).status, 403);
  for (const role of ["property_manager", "accountant", "employee"]) {
    assert.equal((await join(role, [north])).status, 201);
    assert.equal(
      (
        await member("/api/workspace", {
          action: "select",
          organizationId,
          sector: "commercial",
        })
      ).status,
      200,
    );
    assert.equal(
      (await member(sector + "/spaces?propertyId=" + north)).data?.length,
      1,
      role,
    );
    assert.equal(
      (await member(sector + "/spaces?propertyId=" + south)).data?.length,
      0,
      role,
    );
    assert.equal((await member(sector + "/properties/" + south)).status, 404);
    assert.equal((await grant("participant")).status, 403);
    assert.equal(
      (await manager("/api/workspace", { ...membership, role })).status,
      400,
    );
    assert.equal(
      (await member(sector + "/properties", { name: "Forbidden" })).status,
      403,
    );
  }
  console.log(
    "Organization roles, property filtering, grant replacement and revocation passed",
  );
}
