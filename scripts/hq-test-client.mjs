export const origin = process.env.BASE_URL;
if (
  !origin ||
  !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) ||
  process.env.HQ_TEST_ONLY !== "1"
)
  throw Error("Local isolated HQ test only");
export function client(verify) {
  const jar = new Map();
  return async function request(
    path,
    body,
    from = origin,
    method = body ? "POST" : "GET",
  ) {
    const form = body instanceof URLSearchParams;
    const res = await fetch(origin + path, {
      method,
      redirect: "manual",
      headers: {
        origin: from,
        cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "),
        ...(body && !form ? { "content-type": "application/json" } : {}),
      },
      body: body ? (form ? body : JSON.stringify(body)) : undefined,
    });
    for (const h of res.headers.getSetCookie()) {
      const pair = h.split(";")[0];
      jar.set(
        pair.slice(0, pair.indexOf("=")),
        pair.slice(pair.indexOf("=") + 1),
      );
    }
    if (verify && path === "/api/auth/sign-in/email" && res.ok)
      await verify(origin, jar, body.email);
    const text = await res.text();
    const json =
      res.headers.get("content-type")?.includes("application/json") && text
        ? JSON.parse(text)
        : null;
    return {
      status: res.status,
      location: res.headers.get("location"),
      data: json?.data ?? json,
      text,
    };
  };
}
