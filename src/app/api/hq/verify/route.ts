import { NextRequest, NextResponse } from "next/server";
import { primarySession } from "@/lib/auth";
import { verifyOwner } from "@/lib/platform/hq-mfa-server";
import { safeCallbackUrl } from "@/lib/safe-callback-url";

export async function POST(request: NextRequest) {
  const origin = new URL(process.env.BETTER_AUTH_URL || request.nextUrl.origin)
    .origin;
  if (
    request.headers.get("origin") !== origin ||
    request.headers.get("content-type")?.split(";")[0] !==
      "application/x-www-form-urlencoded"
  )
    return new Response(null, { status: 403 });
  const session = await primarySession();
  if (!session?.user.isActive) return new Response(null, { status: 401 });
  const form = await request.formData();
  const status = await verifyOwner(session, String(form.get("code") ?? ""));
  if (status === "unavailable") return new Response(null, { status: 403 });
  const path = safeCallbackUrl(String(form.get("callbackUrl") ?? ""), "/hq");
  const target = new URL(path, origin);
  if (target.origin !== origin || target.pathname.startsWith("/hq/verify"))
    return new Response(null, { status: 400 });
  const retry = new URL("/hq/verify", origin);
  retry.searchParams.set("error", status);
  retry.searchParams.set("callbackUrl", path);
  return NextResponse.redirect(status === "ok" ? target : retry, 303);
}
