import { NextRequest } from "next/server";
import {
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { askFinancialModelAssistant } from "@/lib/services/financial-model-assistant.service";

export const dynamic = "force-dynamic";

export const POST = withPermissionAndDB(
  ["financial_property_view", "financial_reports", "financial_management"],
  { roles: ["admin", "manager"] },
)(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    const body = await request.json();
    if (!body?.propertyId) throw Object.assign(new Error("Property is required"), { statusCode: 400 });
    const result = await askFinancialModelAssistant({
      user,
      propertyId: String(body.propertyId),
      question: String(body.question || ""),
      history: Array.isArray(body.history) ? body.history : [],
      conversationId: typeof body.conversationId === "string" ? body.conversationId : undefined,
      turnIndex: Number.isInteger(body.turnIndex) ? body.turnIndex : undefined,
      trainingAllowed: body.trainingAllowed === true,
      locale: body.locale === "fr" || body.locale === "en" ? body.locale : "unknown",
    });
    return createSuccessResponse(result);
  } catch (error) {
    return handleApiError(error, "Unable to answer financial model question");
  }
});
