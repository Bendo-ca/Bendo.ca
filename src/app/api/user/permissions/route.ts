import { createSuccessResponse, withAccessAndDB, type AuthenticatedAccessUser } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/**
 * Permissions effectives de la personne connectée, et d'elle seule : GET /api/user/permissions.
 * Ce sont celles que le serveur applique déjà à chacune de ses requêtes. Le catalogue des rôles (/api/roles) reste réservé
 * à Bendo HQ ; l'interface n'en a pas besoin pour construire le menu.
 */
export const GET = withAccessAndDB({})(async (user: AuthenticatedAccessUser) =>
  createSuccessResponse({ role: user.originalRole, permissions: user.permissions }),
);
