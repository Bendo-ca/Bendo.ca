import { NextRequest } from "next/server";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import {
  applyFinancialModelScenario,
  financialModelProposalDigest,
  parseToolArguments,
} from "@/lib/services/financial-model-assistant.service";
import { getPropertyValuationSnapshot } from "@/lib/services/property-valuation.service";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory, AuditSeverity } from "@/models/AuditLog";

export const POST = withPermissionAndDB(
  ["financial_property_view", "financial_reports", "financial_management"],
  { roles: ["admin", "manager"] },
)(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  try {
    const body = await request.json().catch(() => null);
    const propertyId = String(body?.propertyId || "");
    const suppliedDigest = String(body?.proposalDigest || "");
    const changes = parseToolArguments(JSON.stringify({ changes: body?.changes || {} })).changes || {};
    if (!propertyId || !suppliedDigest) {
      return createErrorResponse("Property and proposal digest are required", 400);
    }

    const snapshot = await getPropertyValuationSnapshot(user, propertyId);
    const scenario = applyFinancialModelScenario(snapshot.input, changes);
    const expectedDigest = financialModelProposalDigest(scenario.changes, snapshot.input);
    if (expectedDigest !== suppliedDigest) {
      return createErrorResponse("Proposal is stale or has been modified. Ask the assistant to regenerate it.", 409);
    }

    const patch: Record<string, number> = {};
    for (const [key, value] of Object.entries(scenario.changes)) {
      if (key === "operatingExpensesChangePercent") {
        patch.currentOperatingExpenses = Number(scenario.input.currentOperatingExpenses.toFixed(2));
      } else if (key === "currentAnnualRentChangePercent") {
        patch.currentAnnualRent = Number(scenario.input.currentAnnualRent.toFixed(2));
      } else if (key.endsWith("Rate")) {
        patch[`${key}Percent`] = Number((value * 100).toFixed(2));
      } else {
        patch[key] = Number(value.toFixed(2));
      }
    }

    await auditService.logEvent(
      {
        category: AuditCategory.FINANCIAL_MANAGEMENT,
        action: AuditAction.UPDATE,
        severity: AuditSeverity.LOW,
        description: "Applied assistant proposal to valuation form",
        resourceType: "property",
        resourceId: propertyId,
        resourceName: snapshot.input.propertyName,
        details: { proposalDigest: suppliedDigest, changes: scenario.changes, saved: false },
        tags: ["financial_model_assistant", "proposal_apply"],
      },
      auditService.extractContextFromRequest(request, user),
    );

    return createSuccessResponse({
      proposalDigest: expectedDigest,
      changes: scenario.changes,
      patch,
      saved: false,
    });
  } catch (error) {
    return handleApiError(error, "Unable to apply assistant proposal");
  }
});
