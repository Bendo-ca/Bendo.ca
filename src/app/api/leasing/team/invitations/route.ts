import crypto from "crypto";
import { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, handleApiError, withDatabase } from "@/lib/api-utils";
import { getLeasingAccess, canAccessLeasingProperty } from "@/lib/leasing/access";
import { LeasingInvitation, AuditLog } from "@/models";
import { AuditAction, AuditCategory, AuditSeverity } from "@/models/AuditLog";
import { emailService } from "@/lib/email-service";

export const GET = withDatabase(async () => {
  try {
    const access = await getLeasingAccess();
    if (!access?.isOwnerOrManager) return createErrorResponse("Only an owner or property manager can view leasing invitations", 403);
    const invitations = await LeasingInvitation.find({ ownerId: access.user.id }).select("email intendedRole assignments expiresAt acceptedAt revokedAt createdAt").sort({ createdAt: -1 }).lean();
    return createSuccessResponse(invitations);
  } catch (error) { return handleApiError(error); }
});

export const POST = withDatabase(async (request: NextRequest) => {
  try {
    const access = await getLeasingAccess();
    if (!access?.isOwnerOrManager) return createErrorResponse("Only an owner or property manager can invite leasing staff", 403);
    const body = await request.json();
    const email = String(body?.email || "").trim().toLowerCase();
    const intendedRole = body?.intendedRole;
    const assignments = Array.isArray(body?.assignments) ? body.assignments : [];
    if (!/^\S+@\S+\.\S+$/.test(email) || !["leasing_agent", "leasing_supervisor"].includes(intendedRole) || !assignments.length) return createErrorResponse("Email, leasing role, and at least one property assignment are required", 400);
    for (const assignment of assignments) { if (!assignment?.propertyId || !(await canAccessLeasingProperty(String(assignment.propertyId)))) return createErrorResponse("You cannot assign a property outside your authorized scope", 403); }
    const active = await LeasingInvitation.findOne({ ownerId: access.user.id, email, revokedAt: null, acceptedAt: null, expiresAt: { $gt: new Date() } });
    if (active) return createErrorResponse("An active leasing invitation already exists for this email", 409);
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const invitation = await LeasingInvitation.create({ ownerId: access.user.id, email, intendedRole, assignments: assignments.map((assignment: any) => ({ propertyId: assignment.propertyId, unitId: assignment.unitId || null, capabilities: Array.isArray(assignment.capabilities) ? assignment.capabilities : [], endsAt: assignment.endsAt || null })), invitedBy: access.user.id, tokenHash, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
    await AuditLog.logEvent({ category: AuditCategory.USER_MANAGEMENT, action: AuditAction.CREATE, severity: AuditSeverity.MEDIUM, userId: access.user.id as any, userEmail: access.user.email, userRole: access.user.role, resourceType: "leasing_invitation", resourceId: invitation._id, description: "Leasing invitation created", details: { intendedRole, assignmentCount: assignments.length }, source: "api", tags: ["leasing", "invitation"] });
    const invitationUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/auth/setup-password?leasingInvitation=${encodeURIComponent(rawToken)}`;
    const delivery = await emailService.sendEmail({ to: email, subject: "You have been invited to Bendo Leasing", text: `You have been invited to the Bendo Leasing workspace. Accept your invitation: ${invitationUrl}`, html: `<p>You have been invited to the Bendo Leasing workspace.</p><p><a href="${invitationUrl}">Accept your invitation</a></p><p>This link expires in seven days.</p>` });
    // rawToken is delivered only through the invitation email; it is never stored
    // in plain text or returned to the inviter/API client.
    return createSuccessResponse({ id: invitation._id, email: invitation.email, expiresAt: invitation.expiresAt, emailSent: delivery.success }, delivery.success ? "Leasing invitation created" : "Invitation created, but email delivery failed", 201);
  } catch (error) { return handleApiError(error); }
});
