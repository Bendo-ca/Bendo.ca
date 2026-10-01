import { NextRequest } from "next/server";
import {
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { previewPropertyValuation, savePropertyValuationRun } from "@/lib/services/property-valuation.service";

export const dynamic = "force-dynamic";

export const GET = withPermissionAndDB(
  ["financial_property_view", "financial_reports", "financial_management"],
  { roles: ["admin", "manager"] },
)(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    const propertyId = request.nextUrl.searchParams.get("propertyId");
    if (!propertyId) return createSuccessResponse(null, "Select a property to begin");
    const preview = await previewPropertyValuation(user, propertyId);
    return createSuccessResponse(preview, "Property valuation preview calculated");
  } catch (error) {
    return handleApiError(error);
  }
});

export const POST = withPermissionAndDB(
  ["financial_management", "financial_reports"],
  { roles: ["admin", "manager"] },
)(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    const body = await request.json();
    if (!body.propertyId) throw Object.assign(new Error("Property is required"), { statusCode: 400 });
    const run = await savePropertyValuationRun(user, String(body.propertyId), body);
    return createSuccessResponse(run, "Property valuation run saved", 201);
  } catch (error) {
    return handleApiError(error);
  }
});
