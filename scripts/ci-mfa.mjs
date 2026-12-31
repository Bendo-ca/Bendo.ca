import assert from "node:assert/strict";
import { createOTP } from "@better-auth/utils/otp";
import { setTimeout as sleep } from "node:timers/promises";

export async function verifyTestAdmin(origin, jar, email) {
  if (!["admin@e2e.example", "admin@journey.example"].includes(email)) return;
  assert.match(origin, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  const key = process.env.E2E_ADMIN_KEY;
  assert.ok(key, "Missing enrolled CI authenticator");
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch(origin + "/api/hq/verify", {
      method: "POST",
      redirect: "manual",
      headers: {
        origin,
        cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "),
      },
      body: new URLSearchParams({
        code: await createOTP(key).totp(),
        callbackUrl: "/hq",
      }),
    });
    assert.equal(response.status, 303);
    const location = response.headers.get("location");
    if (location === origin + "/hq") return;
    assert.match(location, /error=invalid/);
    if (!attempt) await sleep(31000 - (Date.now() % 30000));
  }
  throw Error("CI admin MFA verification failed");
}
