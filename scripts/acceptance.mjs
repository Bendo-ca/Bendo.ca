import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { MongoClient, ObjectId } from "mongodb";
import { client, origin } from "./hq-test-client.mjs";
import { verifyTestAdmin } from "./ci-mfa.mjs";

const {
  MONGODB_URI: uri,
  E2E_PASSWORD: password,
  E2E_ADMIN_EMAIL: email,
} = process.env;
assert.match(
  uri,
  /^mongodb:\/\/127\.0\.0\.1:\d+\/(bendo_journey|bendo_hq_test)\?replicaSet=\w+$/,
);
assert.ok(password && process.env.E2E_ADMIN_KEY);
const mongo = new MongoClient(uri);
const db = mongo.db();
const run = Date.now();
const login = "/api/auth/sign-in/email";
const admin = client(verifyTestAdmin);
const success = (r) => {
  assert.ok(
    [200, 201].includes(r.status),
    r.status + " " + (r.data?.error ?? "unexpected response"),
  );
  return r.data?.data ?? r.data;
};
// Earlier CI journeys share the ten-login, five-minute window. Keep the
// application limiter active and retry only a throttled sign-in, once.
async function signIn(request, address) {
  const credentials = { email: address, password };
  const response = await request(login, credentials);
  if (response.status !== 429) return success(response);
  console.log("Waiting for the shared sign-in window to reset");
  await sleep(301_000);
  return success(await request(login, credentials));
}

async function account(role, i) {
  const email = "accept-" + run + "-" + i + "@e2e.example";
  const p = success(
    await admin("/api/users", {
      role,
      email,
      password,
      firstName: "Test",
      lastName: "Account",
      phone: "+1514234568" + i,
    }),
  );
  const id = p._id ?? p.id;
  assert.match(id, /^[a-f0-9]{24}$/);
  if (role === "tenant")
    for (const newStatus of ["under_review", "approved"])
      success(
        await admin("/api/tenants/" + id + "/status", {
          newStatus,
          reason: "Test",
        }),
      );
  const request = client();
  await signIn(request, email);
  return { request, email, id };
}
try {
  const owner = await signIn(admin, email);
  success(await admin("/api/admin/organizations"));
  const a = await account("manager", 1),
    b = await account("manager", 2);
  const workspace = async (user, name) =>
    success(
      await user.request("/api/workspace", {
        action: "create",
        name,
        sectors: ["commercial"],
      }),
    ).organizationId;
  const org = await workspace(a, "Acceptance A"),
    other = await workspace(b, "Acceptance B");
  assert.notEqual(org, other);
  const properties = "/api/sectors/commercial/properties";
  const property = success(await a.request(properties, { name: "A " + run }));
  const foreign = success(await b.request(properties, { name: "B " + run }));
  assert.equal((await a.request(properties + "/" + foreign.id)).status, 404);
  assert.ok(
    !success(await a.request(properties)).some((p) => p.id === foreign.id),
  );
  assert.equal(
    (
      await a.request("/api/workspace", {
        action: "select",
        organizationId: other,
        sector: "commercial",
      })
    ).status,
    403,
  );
  console.log("Organization isolation passed");
  const edit = async (role) =>
    success(
      await a.request("/api/workspace", {
        organizationId: org,
        action: "add-member",
        role,
        email: b.email,
      }),
    );
  await edit("org_admin");
  success(
    await b.request("/api/workspace", {
      action: "select",
      organizationId: org,
      sector: "commercial",
    }),
  );
  assert.equal((await b.request("/hq")).status, 404);
  assert.equal((await b.request("/api/admin/organizations")).status, 403);
  await edit("employee");
  success(await b.request(properties + "/" + property.id));
  success(
    await a.request("/api/workspace", {
      action: "remove-member",
      organizationId: org,
      userId: b.id,
    }),
  );
  assert.equal((await b.request(properties + "/" + property.id)).status, 403);
  const changes = await db.collection("audit_logs").find({
    resourceId:new ObjectId(org), tags:"membership", "details.targetId":b.id
  }).sort({timestamp:1}).toArray();
  assert.deepEqual(changes.map(x=>x.newValues.role ?? x.newValues.isActive),["org_admin","employee",false]);
  assert.ok(changes.every(x=>x.authUserId===a.id));
  console.log("HQ denial and same-session employee revocation passed");
  const plan = async (plan) =>
    success(
      await admin("/api/admin/organizations/" + org, { plan }, origin, "PATCH"),
    );
  await plan("professional");
  success(
    await a.request("/api/workspace", {
      action: "add-sector",
      organizationId: org,
      sector: "industrial",
    }),
  );
  const path = "/api/sectors/industrial/properties";
  const industrial = success(await a.request(path, { name: "Keep " + run }));
  await plan("essential");
  assert.equal((await a.request(path + "/" + industrial.id)).status, 403);
  const audit = await db
    .collection("audit_logs")
    .find({ resourceId: new ObjectId(org), tags: "plan" })
    .sort({ timestamp: 1 })
    .toArray();
  assert.deepEqual(
    audit.map((x) => [x.oldValues.plan, x.newValues.plan]),
    [
      ["essential", "professional"],
      ["professional", "essential"],
    ],
  );
  assert.ok(
    audit.every(
      (x) => x.authUserId === owner.user.id && x.timestamp instanceof Date,
    ),
  );
  await plan("professional");
  assert.deepEqual(
    success(await a.request(path + "/" + industrial.id)),
    industrial,
  );
  console.log("Downgrade retention and attributed plan audit passed");
  const one = await account("tenant", 3),
    two = await account("tenant", 4);
  const doc = {
    _id: new ObjectId(),
    name: "Private-" + run,
    uploadedBy: new ObjectId(one.id),
    tenantId: new ObjectId(one.id),
    fileUrl: "/private/test.pdf",
    type: "other",
    category: "general",
    sharedWith: [],
    deletedAt: null,
  };
  await db.collection("documents").insertOne(doc);
  const docs = "/api/tenant/documents",
    url = docs + "/" + doc._id;
  success(await one.request(url));
  const own = await one.request(docs),
    unrelated = await two.request(docs);
  success(own);
  success(unrelated);
  assert.ok(own.text.includes(doc.name) && !unrelated.text.includes(doc.name));
  for (const target of [url, url + "/download"])
    assert.ok([403, 404].includes((await two.request(target)).status));
  console.log("Tenant document list, detail and download isolation passed");
  execFileSync(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "src/scripts/acceptance-migration.ts",
      a.id,
    ],
    { stdio: "inherit" },
  );
} finally {
  await mongo.close();
}
