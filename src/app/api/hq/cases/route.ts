import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { primarySession } from "@/lib/auth";
import { platformRole } from "@/lib/platform/hq-access";
import { hasOwnerProof } from "@/lib/platform/hq-mfa-server";
import { caseStore } from "@/lib/platform/staff-cases";

export async function POST(request: Request) {
  const origin = new URL(process.env.BETTER_AUTH_URL || request.url).origin;
  if (
    request.headers.get("origin") !== origin ||
    request.headers.get("content-type")?.split(";")[0] !==
      "application/x-www-form-urlencoded"
  )
    return new Response(null, { status: 403 });
  const session = await primarySession();
  const role = session && platformRole(session.user);
  if (
    !session ||
    !role ||
    role === "platform_owner" ||
    !(await hasOwnerProof(session))
  )
    return new Response(null, { status: 403 });
  const form = await request.formData();
  const action = form.get("action");
  const note = String(form.get("note") ?? "").trim();
  if (!note || note.length > 200 || form.get("role") !== role)
    return new Response(null, { status: 400 });
  const store = await caseStore();
  const actor = session.user.id;
  // Actor and timestamp are committed atomically with each transition.
  const target = new URL("/hq", origin);
  if (action === "open") {
    const result = await store.insertOne({
      role,
      subject: note,
      openedBy: actor,
      openedAt: new Date(),
    });
    target.hash = "case-" + result.insertedId;
  } else if (action === "resolve") {
    const id = String(form.get("id") ?? "");
    if (!/^[a-f0-9]{24}$/i.test(id)) return new Response(null, { status: 400 });
    const result = await store.updateOne(
      { _id: new ObjectId(id), role, resolvedAt: { $exists: false } },
      { $set: { resolution: note, resolvedBy: actor, resolvedAt: new Date() } },
    );
    if (!result.modifiedCount) return new Response(null, { status: 409 });
  } else return new Response(null, { status: 400 });
  return NextResponse.redirect(target, 303);
}
