import crypto from "crypto";
import { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, handleApiError, withDatabase } from "@/lib/api-utils";
import { getLeasingAccess, canAccessLeasingProperty } from "@/lib/leasing/access";
import { LeasingInvitation, AuditLog } from "@/models";
import { AuditAction, AuditCategory, AuditSeverity } from "@/models/AuditLog";
import { emailService } from "@/lib/email-service";
import { ObjectId } from "mongodb";
import { setUserPassword } from "@/lib/auth-credentials";
import { upsertAuthUser } from "@/lib/auth-sql";
import { LeasingAgentProfile, LeasingAssignment, User } from "@/models";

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
    const agentUserId = new ObjectId().toString();
    const aliasLocalPart = `${email.split("@")[0].replace(/[^a-z0-9]/gi, ".").replace(/\.+/g, ".").replace(/^\.|\.$/g, "") || "agent"}.${crypto.randomBytes(3).toString("hex")}`;
    const loginEmail = `${aliasLocalPart}@leasing.bendo.ca`.toLowerCase();
    const temporaryPassword = `Be!${crypto.randomBytes(9).toString("base64url")}9`;
    const firstName = aliasLocalPart.split(".")[0] || "Leasing";
    await upsertAuthUser({ id: agentUserId, name: "Leasing Agent", email: loginEmail, emailVerifiedFlag: true, role: "leasing_agent", isActive: true, isLocked: false, firstName, lastName: "Agent", createdAt: new Date(), updatedAt: new Date() });
    await setUserPassword(agentUserId, temporaryPassword, { revokeSessions: false });
    const mongoose = (await import("mongoose")).default;
    if (mongoose.connection.readyState === 1) await User.create({ _id: agentUserId, firstName, lastName: "Agent", email: loginEmail, role: "leasing_agent", isActive: true });
    await LeasingAgentProfile.findOneAndUpdate({ userId: agentUserId }, { $set: { displayName: `${firstName} Agent`, status: "active" } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    const normalizedAssignments = assignments.map((assignment: any) => ({ propertyId: assignment.propertyId, unitId: assignment.unitId || null, capabilities: Array.isArray(assignment.capabilities) ? assignment.capabilities : [], endsAt: assignment.endsAt || null }));
    for (const assignment of normalizedAssignments) await LeasingAssignment.create({ ownerId: access.user.id, userId: agentUserId, role: intendedRole, assignedBy: access.user.id, isActive: true, ...assignment });
    const invitation = await LeasingInvitation.create({ ownerId: access.user.id, email, intendedRole, assignments: normalizedAssignments, invitedBy: access.user.id, agentUserId, tokenHash, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
    await AuditLog.logEvent({ category: AuditCategory.USER_MANAGEMENT, action: AuditAction.CREATE, severity: AuditSeverity.MEDIUM, userId: access.user.id as any, userEmail: access.user.email, userRole: access.user.role, resourceType: "leasing_invitation", resourceId: invitation._id, description: "Leasing invitation created", details: { intendedRole, assignmentCount: assignments.length }, source: "api", tags: ["leasing", "invitation"] });
    const loginUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/auth/signin`;
    const delivery = await emailService.sendEmail({ to: email, subject: "Your Bendo Leasing credentials", text: `Your Bendo Leasing account is ready. Login: ${loginEmail}\nTemporary password: ${temporaryPassword}\nSign in: ${loginUrl}\nChange this password immediately after signing in.`, html: `<p>Your Bendo Leasing account is ready.</p><p><strong>Login:</strong> ${loginEmail}<br/><strong>Temporary password:</strong> ${temporaryPassword}</p><p><a href="${loginUrl}">Sign in to Bendo Leasing</a></p><p>Change this temporary password immediately after signing in.</p>` });
    // rawToken is delivered only through the invitation email; it is never stored
    // in plain text or returned to the inviter/API client.
    return createSuccessResponse({ id: invitation._id, email: invitation.email, loginEmail, expiresAt: invitation.expiresAt, emailSent: delivery.success }, delivery.success ? "Leasing account provisioned and credentials sent" : "Leasing account provisioned, but credential email delivery failed", 201);
  } catch (error) { return handleApiError(error); }
});
