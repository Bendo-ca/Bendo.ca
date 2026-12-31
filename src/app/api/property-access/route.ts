import { auth } from "@/lib/auth";
import { getAuthUserById } from "@/lib/auth-sql";
import connectDB from "@/lib/mongodb";
import Organization from "@/models/Organization";
import OrganizationMember from "@/models/OrganizationMember";
import SectorRecord from "@/models/SectorRecord";
import SectorSpace from "@/models/SectorSpace";
import SectorProperty from "@/models/SectorProperty";
import {
  isPropertyRole,
  propertyGrantKey,
  type PropertyRole,
} from "@/lib/platform/property-grants";

type Grant = {
  _id: string;
  role: PropertyRole;
  grantedBy: string;
  updatedAt: Date;
};
const denied = () => new Response(null, { status: 403 });

async function context(
  organizationId: string,
  propertyId: string,
  userId: string,
) {
  const key = propertyGrantKey(organizationId, propertyId, userId);
  if (!key) return null;
  const db = await connectDB();
  if (!db) throw new Error("Database unavailable");
  const property = await SectorProperty.findOne({
    _id: propertyId,
    organizationId,
    status: "active",
  })
    .select("name sector")
    .lean();
  if (
    !property ||
    !(await Organization.exists({
      _id: organizationId,
      status: "active",
      enabledSectors: property.sector,
    }))
  )
    return null;
  return {
    key,
    property,
    grants: db.connection.collection<Grant>("property_grants"),
  };
}

// Read live, building-specific totals without exposing records or tenant details.
export async function GET(request: Request) {
  const session = await auth();
  if (!session) return denied();
  const params = new URL(request.url).searchParams;
  const ctx = await context(
    params.get("organizationId") ?? "",
    params.get("propertyId") ?? "",
    session.user.id,
  );
  if (!ctx) return denied();
  const grant = await ctx.grants.findOne({ _id: ctx.key });
  if (!grant || !isPropertyRole(grant.role)) return denied();
  const scope = {
    organizationId: params.get("organizationId")!,
    propertyId: ctx.property._id,
    sector: ctx.property.sector,
  };
  const summary: { spaces?: number; openWorkOrders?: number } = {};
  if (grant.role === "property_owner") {
    summary.spaces = await SectorSpace.countDocuments({
      ...scope,
      status: { $ne: "offline" },
    });
  }
  if (
    grant.role === "property_owner" ||
    grant.role === "maintenance_technician"
  ) {
    summary.openWorkOrders = await SectorRecord.countDocuments({
      ...scope,
      kind: "work_order",
      status: { $in: ["open", "in_progress"] },
    });
  }
  return Response.json(
    {
      role: grant.role,
      name: ctx.property.name,
      sector: ctx.property.sector,
      ...summary,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

// PUT replaces one explicit assignment. A null role revokes it.
export async function PUT(request: Request) {
  const session = await auth();
  if (
    !session ||
    request.headers.get("origin") !==
      new URL(process.env.BETTER_AUTH_URL || request.url).origin ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return denied();
  const body = await request.json().catch(() => null);
  if (
    !body ||
    (body.role !== null && !isPropertyRole(body.role)) ||
    body.userId === session.user.id
  )
    return denied();
  const { organizationId, propertyId, userId, role } = body;
  const ctx = await context(organizationId, propertyId, userId);
  if (!ctx) return denied();
  const manager = await OrganizationMember.exists({
    organizationId,
    userId: session.user.id,
    isActive: true,
    role: { $in: ["org_owner", "org_admin"] },
    allowedSectors: ctx.property.sector,
    assignedPropertyIds: { $size: 0 },
  });
  if (!manager) return denied();
  if (role === null) await ctx.grants.deleteOne({ _id: ctx.key });
  else {
    const person = await getAuthUserById(userId);
    if (
      !person?.isActive ||
      person.isLocked ||
      person.deletedAt ||
      person.id !== userId ||
      (person.approvalStatus && person.approvalStatus !== "approved")
    )
      return denied();
    await ctx.grants.updateOne(
      { _id: ctx.key },
      { $set: { role, grantedBy: session.user.id, updatedAt: new Date() } },
      { upsert: true },
    );
  }
  return new Response(null, { status: 204 });
}
