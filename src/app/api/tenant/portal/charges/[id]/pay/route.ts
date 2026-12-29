/**
 * Bendo - Paiement d'un frais depuis le portail de l'occupant
 * POST /api/tenant/portal/charges/[id]/pay : paiement SIMULÉ (aucun argent réel) du solde complet d'un frais de la personne
 * connectée. Refusé (503) tant que les paiements simulés ne sont pas activés : aucun fournisseur réel n'est branché.
 */
export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { UserRole } from "@/types";
import { AuthenticatedAccessUser, createErrorResponse, createSuccessResponse, handleApiError, withPermissionAndDB } from "@/lib/api-utils";
import { payPortalCharge } from "@/lib/portal/server";

export const POST = withPermissionAndDB("payment_portal", { roles: [UserRole.TENANT] })(
  async (user: AuthenticatedAccessUser, _request: NextRequest, context: { params: Promise<{ id: string }> }) => {
    try {
      const { id } = await context.params;
      const result = await payPortalCharge(user.id, id);
      if (!result.ok) return createErrorResponse(result.error, result.status);
      return createSuccessResponse({ charge: result.charge, simulated: true }, "Simulated payment recorded");
    } catch (error) {
      return handleApiError(error);
    }
  },
);
