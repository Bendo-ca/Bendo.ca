import type { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, withAccessAndDB, type AuthenticatedAccessUser } from "@/lib/api-utils";
import { paymentsToCsv } from "@/lib/portfolio/payments";
import { loadPayments } from "@/lib/portfolio/payments-server";
import { isReportPeriod } from "@/lib/portfolio/reports";
import { SECTOR_NAMES } from "@/lib/sectors/profiles";

export const dynamic = "force-dynamic";

/** Lignes envoyées à l'écran ; les totaux portent toujours sur toute la période et le CSV contient tout. */
const MAX_ROWS = 200;

/**
 * Encaissements par date de paiement (lecture seule) : GET /api/portfolio/payments?period=month|quarter|year|last12
 * Ajoutez `format=csv` (et `lang=en` au besoin) pour le télécharger. L'isolation est dans `loadPayments`.
 */
export const GET = withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const params = new URL(request.url).searchParams;
  const period = params.get("period") ?? "month";
  if (!isReportPeriod(period)) return createErrorResponse("invalid_period", 400);

  const loaded = await loadPayments(user, period);
  if (params.get("format") === "csv") {
    const lang = params.get("lang") === "en" ? "en" : "fr";
    return new Response(paymentsToCsv(loaded, (sector) => SECTOR_NAMES[sector]?.[lang] ?? sector, lang), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="encaissements-${period}-${loaded.today}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }
  return createSuccessResponse({ ...loaded, rows: loaded.rows.slice(0, MAX_ROWS), count: loaded.rows.length });
});
