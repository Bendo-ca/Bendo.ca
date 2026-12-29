/**
 * Bendo - Rattachement d'un compte existant à une fiche d'occupant
 * POST /api/tenant/portal/link { token } : la personne connectée accepte la demande de rattachement reçue par courriel.
 * Le jeton n'ouvre que le compte dont le courriel est celui de l'invitation ; il ne sert qu'une fois.
 */
export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { UserRole } from "@/types";
import { AuthenticatedAccessUser, createErrorResponse, createSuccessResponse, handleApiError, parseRequestBody, withPermissionAndDB } from "@/lib/api-utils";
import { markTokenAsUsed, validateInvitationToken } from "@/lib/invitation-utils";
import { linkPartyToUser } from "@/lib/portal/server";

export const POST = withPermissionAndDB("payment_history", { roles: [UserRole.TENANT] })(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    const { success, data: body } = await parseRequestBody(request);
    const token = success && body && typeof (body as { token?: unknown }).token === "string" ? (body as { token: string }).token : "";
    if (!token) return createErrorResponse("invalid_token", 400);

    const checked = await validateInvitationToken(token, "party_link");
    const invitation = checked.invitation;
    if (!checked.success || !invitation?.sectorParty) return createErrorResponse("invalid_token", 400);
    // Seul le compte qui porte le courriel de l'invitation peut l'accepter (même si quelqu'un d'autre a reçu le lien).
    if (String(user.email ?? "").trim().toLowerCase() !== invitation.email.trim().toLowerCase()) return createErrorResponse("email_mismatch", 403);

    const linked = await linkPartyToUser({
      organizationId: String(invitation.sectorParty.organizationId),
      partyId: String(invitation.sectorParty.partyId),
      userId: user.id,
      email: invitation.email,
    });
    if (!linked.ok && linked.error !== "already_linked_to_you") return createErrorResponse(linked.error, linked.status);
    await markTokenAsUsed(token);
    return createSuccessResponse({ linked: true, sector: linked.ok ? linked.sector : null }, "Account linked");
  } catch (error) {
    return handleApiError(error);
  }
});
