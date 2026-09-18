import { NextRequest } from "next/server";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { parseFinancialContext } from "@/lib/finance/reporting-context";
import { financialPerformanceService } from "@/lib/services/financial-performance.service";

export const dynamic = "force-dynamic";

export const GET = withPermissionAndDB([
  "financial_dashboard_view",
  "financial_reports",
])(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const context = await parseFinancialContext(user, request);
      if (!context.propertyIds.length) {
        return createSuccessResponse(
          {
            context: {
              startDate: context.startDate.toISOString(),
              endDate: context.endDate.toISOString(),
              basis: context.basis,
              valueKinds: context.valueKinds,
              currency: context.currency,
              timezone: context.timezone,
            },
            properties: [],
            totals: null,
            warnings: [],
            sourceCounts: {},
          },
          "No authorized properties are available",
        );
      }
      const overview = await financialPerformanceService.overview(context);
      return createSuccessResponse(overview, "Financial performance calculated");
    } catch (error) {
      if (error instanceof Error && "statusCode" in error) {
        return createErrorResponse(
          error.message,
          Number((error as Error & { statusCode: number }).statusCode),
        );
      }
      return handleApiError(error);
    }
  },
);
