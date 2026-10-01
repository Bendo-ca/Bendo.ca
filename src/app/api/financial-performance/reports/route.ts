import { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { parseFinancialContext } from "@/lib/finance/reporting-context";
import { financialPerformanceService } from "@/lib/services/financial-performance.service";

const REPORTS = new Set([
  "property-operating-statement",
  "noi",
  "cash-flow",
  "income-collection",
  "expenses",
  "mortgage-debt-service",
  "capital-expenditures",
  "budget-actual",
  "portfolio-performance",
  "property-comparison",
  "transaction-detail",
]);

export const GET = withPermissionAndDB("financial_reports")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const report = request.nextUrl.searchParams.get("report") || "property-operating-statement";
      if (!REPORTS.has(report)) return createErrorResponse("Unknown financial report", 400);
      const context = await parseFinancialContext(user, request);
      const data = await financialPerformanceService.overview(context);
      return createSuccessResponse(
        {
          report,
          title: report.split("-").map((part) => part[0].toUpperCase() + part.slice(1)).join(" "),
          managementReport: true,
          disclaimer: "Bendo’s financial reports are Quebec, Canada management tools based on the information entered or connected to the platform. They are not financial statements, tax advice, Regie/TAL legal advice, or a certified appraisal. Consult a Quebec-qualified accountant for GST/QST, income tax, and official reporting treatment.",
          data,
        },
        "Financial report generated",
      );
    } catch (error) {
      return handleApiError(error);
    }
  },
);
