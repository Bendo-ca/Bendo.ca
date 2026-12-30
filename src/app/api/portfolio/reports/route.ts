import type { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, withAccessAndDB, type AuthenticatedAccessUser } from "@/lib/api-utils";
import { isReportPeriod, reportToCsv } from "@/lib/portfolio/reports";
import { loadReport } from "@/lib/portfolio/reports-server";
import { SECTOR_NAMES } from "@/lib/sectors/profiles";

export const dynamic = "force-dynamic";

/**
 * Rapport financier du portefeuille (lecture seule) : GET /api/portfolio/reports?period=month|quarter|year|last12
 * Ajoutez `format=csv` (et `lang=en` au besoin) pour le télécharger. L'isolation est celle du portefeuille (voir
 * `loadReport`) : aucune règle d'accès n'est ici.
 */
export const GET = withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const params = new URL(request.url).searchParams;
  const period = params.get("period") ?? "month";
  if (!isReportPeriod(period)) return createErrorResponse("invalid_period", 400);

  const loaded = await loadReport(user, period);
  if (params.get("format") === "csv") {
    const lang = params.get("lang") === "en" ? "en" : "fr";
    const body = reportToCsv(loaded.report, (sector) => SECTOR_NAMES[sector]?.[lang] ?? sector, lang);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="rapport-${period}-${loaded.report.today}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }
  return createSuccessResponse({ ...loaded.report, truncated: loaded.truncated, denied: loaded.denied });
});
