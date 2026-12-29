/**
 * Bendo - Portail de l'occupant (secteurs du moteur)
 * GET /api/tenant/portal : les ententes et les frais de la personne connectée dans tous les secteurs où une fiche
 * d'occupant est rattachée à son compte. Jamais rien d'autre : l'identifiant du compte vient de la session.
 */
export const dynamic = "force-dynamic";

import { UserRole } from "@/types";
import { AuthenticatedAccessUser, createSuccessResponse, handleApiError, withPermissionAndDB } from "@/lib/api-utils";
import { loadPortal } from "@/lib/portal/server";

export const GET = withPermissionAndDB("payment_history", { roles: [UserRole.TENANT] })(async (user: AuthenticatedAccessUser) => {
  try {
    return createSuccessResponse(await loadPortal(user.id));
  } catch (error) {
    return handleApiError(error);
  }
});
