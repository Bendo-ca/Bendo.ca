import { createHmac, timingSafeEqual } from "node:crypto";
import { createOTP } from "@better-auth/utils/otp";

export function ownerSecret(id: string, config?: string): string | null {
  if (!config) return null;
  try {
    const records: unknown = JSON.parse(config);
    if (
      !records ||
      typeof records !== "object" ||
      Array.isArray(records) ||
      !Object.hasOwn(records, id)
    )
      return null;
    const secret = (records as Record<string, unknown>)[id];
    if (typeof secret !== "string" || !/^[A-Za-z0-9_-]{32,128}$/.test(secret))
      return null;
    if (Object.values(records).filter((value) => value === secret).length !== 1)
      return null;
    return secret;
  } catch {
    return null;
  }
}

export function sessionProof(
  secret: string,
  userId: string,
  sessionId: string,
) {
  return createHmac("sha256", secret)
    .update(JSON.stringify(["hq-proof-v1", userId, sessionId]))
    .digest("hex");
}

export async function matchesCode(secret: string, code: string, step: number) {
  if (!/^[0-9]{6}$/.test(code)) return false;
  const expected = await createOTP(secret).hotp(step);
  return timingSafeEqual(Buffer.from(expected), Buffer.from(code));
}
