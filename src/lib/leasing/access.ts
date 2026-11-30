import "server-only";
import { auth } from "@/lib/auth";
import { LeasingAgentProfile, LeasingAssignment, Property } from "@/models";

export type LeasingCapability = "manage_listing_content" | "reply_to_inquiries" | "schedule_viewings" | "move_workflow" | "request_documents" | "prepare_leases" | "send_for_manager_approval" | "invite_agents" | "view_limited_screening" | "approve_tenancy" | "send_lease";

export async function getLeasingAccess(propertyId?: string, unitId?: string) {
  const session = await auth();
  if (!session?.user?.isActive) return null;
  const user = session.user;
  if (user.role === "admin" || user.role === "manager") return { user, profile: null, assignments: [], isOwnerOrManager: true, capabilities: ["manage_listing_content", "reply_to_inquiries", "schedule_viewings", "move_workflow", "request_documents", "prepare_leases", "send_for_manager_approval", "invite_agents", "view_limited_screening", "approve_tenancy", "send_lease"] as LeasingCapability[] };
  const profile = await LeasingAgentProfile.findOne({ userId: user.id, status: "active", verificationStatus: "verified" }).lean();
  if (!profile) return null;
  const now = new Date();
  const assignments = await LeasingAssignment.find({ userId: user.id, isActive: true, startsAt: { $lte: now }, $or: [{ endsAt: null }, { endsAt: { $gt: now } }] }).lean();
  if (!assignments.length) return null;
  const scoped = propertyId ? assignments.filter((assignment: any) => String(assignment.propertyId) === propertyId && (!unitId || !assignment.unitId || String(assignment.unitId) === unitId)) : assignments;
  if (propertyId && !scoped.length) return null;
  const capabilities = [...new Set(scoped.flatMap((assignment: any) => assignment.capabilities || []))] as LeasingCapability[];
  return { user, profile, assignments: scoped, isOwnerOrManager: false, capabilities };
}

export async function canAccessLeasingProperty(propertyId: string, capability?: LeasingCapability) {
  const access = await getLeasingAccess(propertyId);
  if (!access) return null;
  if (!access.isOwnerOrManager && capability && !access.capabilities.includes(capability)) return null;
  // A property may never be reached just because its id was guessed: agent scope
  // is checked above, while managers must own or manage this property.
  if (access.isOwnerOrManager) {
    const property = await Property.findById(propertyId).select("ownerId managerId").lean() as any;
    if (!property || (String(property.ownerId) !== access.user.id && String(property.managerId) !== access.user.id && access.user.role !== "admin")) return null;
  }
  return access;
}

export async function accessibleLeasingPropertyIds() {
  const access = await getLeasingAccess();
  if (!access) return null;
  if (!access.isOwnerOrManager) return { access, propertyIds: access.assignments.map((assignment: any) => String(assignment.propertyId)).filter(Boolean) };
  if (access.user.role === "admin") return { access, propertyIds: null };
  const properties = await Property.find({ $or: [{ ownerId: access.user.id }, { managerId: access.user.id }] }).select("_id").lean();
  return { access, propertyIds: properties.map((property: any) => String(property._id)) };
}
