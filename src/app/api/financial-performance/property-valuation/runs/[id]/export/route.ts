import {
  createErrorResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import {
  exportValuationExcel,
  exportValuationPdf,
  getAuthorizedValuationRun,
} from "@/lib/services/property-valuation.service";

export const dynamic = "force-dynamic";

export const GET = withPermissionAndDB(
  ["financial_export", "financial_reports"],
  { roles: ["admin", "manager"] },
)(async (user: AuthenticatedAccessUser, request: Request, context: { params: Promise<{ id: string }> }) => {
  try {
    const { id } = await context.params;
    const format = new URL(request.url).searchParams.get("format") || "pdf";
    const run = await getAuthorizedValuationRun(user, id);
    if (format === "xlsx") {
      const buffer = await exportValuationExcel(run);
      return new Response(buffer as BodyInit, {
        headers: {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": `attachment; filename="bendo-property-valuation-${id}.xlsx"`,
          "cache-control": "private, no-store",
        },
      });
    }
    if (format === "pdf") {
      const buffer = await exportValuationPdf(run);
      return new Response(buffer as BodyInit, {
        headers: {
          "content-type": "application/pdf",
          "content-disposition": `attachment; filename="bendo-property-valuation-${id}.pdf"`,
          "cache-control": "private, no-store",
        },
      });
    }
    return createErrorResponse("Unsupported export format", 400);
  } catch (error) {
    return handleApiError(error);
  }
});
