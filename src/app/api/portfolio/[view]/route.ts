import type { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, withAccessAndDB, type AuthenticatedAccessUser } from "@/lib/api-utils";
import { isPortfolioView, parsePortfolioFilter, queryPortfolio } from "@/lib/portfolio/model";
import { loadPortfolio } from "@/lib/portfolio/server";

export const dynamic = "force-dynamic";

type RouteContext = { params?: Promise<Record<string, string | string[]>> };

/**
 * Portefeuille unifié (lecture seule) : /api/portfolio/properties | occupants | agreements | charges.
 * Réunit le résidentiel d'origine et les secteurs auxquels la personne a accès. Aucune règle d'accès n'est ici :
 * l'isolation est appliquée par le chargeur (propriétaire, organisation, abonnement, rôle, immeubles assignés).
 * Paramètres : sector, q (recherche), status, limit (max 200), offset.
 */
export const GET = withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest, context: RouteContext) => {
  const view = (await context.params)?.view;
  if (!isPortfolioView(view)) return createErrorResponse("unknown_view", 404);

  const filter = parsePortfolioFilter(new URL(request.url).searchParams);
  const loaded = await loadPortfolio(user, view);
  const page = queryPortfolio(view, loaded.rows, filter);
  return createSuccessResponse(
    { items: page.items, total: page.total, bySector: page.bySector, truncated: loaded.truncated, denied: loaded.denied },
    undefined,
    { page: Math.floor(filter.offset / filter.limit) + 1, limit: filter.limit, total: page.total, totalPages: Math.max(1, Math.ceil(page.total / filter.limit)) },
  );
});
