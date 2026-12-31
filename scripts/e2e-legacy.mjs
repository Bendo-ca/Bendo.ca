import assert from "node:assert/strict";
import { client, origin } from "./hq-test-client.mjs";
const password = process.env.HQ_TEST_PASSWORD;
const legacy = client(),
  other = client();
const email = process.env.HQ_LEGACY_EMAIL;
assert.ok(email?.endsWith("@e2e.example") && password);
for (const [request, address] of [
  [legacy, email],
  [other, "manager@e2e.example"],
]) {
  assert.equal(
    (await request("/api/auth/sign-in/email", { email: address, password }))
      .status,
    200,
  );
}
const body = {
  name: "Legacy " + Date.now(),
  type: "apartment",
  address: {
    street: "1 Test Street",
    city: "Montreal",
    state: "QC",
    zipCode: "H2X 1Y4",
    country: "Canada",
  },
};
const created = await legacy("/api/properties", body);
assert.equal(created.status, 200, created.data?.error);
const path = "/api/properties/" + created.data._id;
assert.equal((await legacy(path)).data?.name, body.name);
assert.equal((await legacy(path + "/units")).status, 200);
assert.ok([403, 404].includes((await other(path)).status));
assert.ok(
  [403, 404].includes(
    (await other(path, { name: "Blocked" }, origin, "PUT")).status,
  ),
);
assert.equal(
  (await legacy(path, { ...body, name: "Updated" }, origin, "PUT")).status,
  200,
);
assert.equal((await legacy(path)).data?.name, "Updated");
for (const endpoint of [
  "properties",
  "leases",
  "payments",
  "invoices",
  "maintenance",
]) {
  const res = await legacy("/api/" + endpoint);
  assert.equal(res.status, 200, endpoint + " " + res.status);
}
console.log(
  "Legacy property edits, ownership isolation and operational lists passed",
);
