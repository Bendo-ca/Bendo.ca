import type { NextRequest } from "next/server";
import { withAccessAndDB, type AuthenticatedAccessUser } from "@/lib/api-utils";
import { updatePlatformPlan } from "@/lib/platform/update-plan";

export const dynamic = "force-dynamic";

/** Change l'abonnement et les places de secteur d'une organisation (facturation simulée : décision manuelle d'un administrateur). */
export const PATCH = withAccessAndDB({})(async (
  user: AuthenticatedAccessUser,
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  return updatePlatformPlan(
    user,
    request,
    id,
    body?.plan,
    body?.extraSectorSlots,
  );
});
