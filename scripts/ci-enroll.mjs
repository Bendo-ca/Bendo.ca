import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";

// Run the real first-admin setup before starting the enrolled CI server.
const email = process.argv[2];
assert.ok(["admin@journey.example", "admin@e2e.example"].includes(email));
assert.equal(process.env.MYSQL_HOST, "127.0.0.1");
assert.ok(["bendo_journey", "bendo_ci"].includes(process.env.MYSQL_DATABASE));
assert.ok(
  process.env.MONGODB_URI?.startsWith(
    "mongodb://127.0.0.1:27017/" + process.env.MYSQL_DATABASE + "?",
  ),
);
const origin = "http://127.0.0.1:31992";
const password = "Ci!4" + randomBytes(16).toString("hex");
const key = randomBytes(32).toString("hex");
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "31992",
  ],
  {
    stdio: "ignore",
    env: { ...process.env, BETTER_AUTH_URL: origin, APP_URL: origin },
  },
);
try {
  for (let i = 0; i < 60; i++) {
    assert.equal(server.exitCode, null);
    if ((await fetch(origin + "/api/health").catch(() => null))?.ok) break;
    await sleep(1000);
  }
  assert.equal(server.exitCode, null);
  const response = await fetch(origin + "/api/setup/create-admin", {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      "x-setup-secret": process.env.SETUP_SECRET,
    },
    body: JSON.stringify({
      email,
      password,
      firstName: "Ada",
      lastName: "Admin",
    }),
  });
  assert.ok(response.ok, "CI owner setup failed " + response.status);
  const id = (await response.json()).data.data._id;
  assert.match(id, /^[a-f0-9]{24}$/);
  console.log("export BENDO_HQ_OWNER_IDS=" + id);
  console.log(
    "export BENDO_HQ_TOTP_KEYS='" + JSON.stringify({ [id]: key }) + "'",
  );
  console.log("export E2E_PASSWORD='" + password + "'");
  console.log("export E2E_ADMIN_KEY=" + key);
} finally {
  if (server.exitCode === null) {
    const exit = once(server, "exit");
    server.kill();
    await exit;
  }
}
