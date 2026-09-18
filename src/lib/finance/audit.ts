import { auditService } from "@/lib/audit-service";
import type { AuthenticatedAccessUser } from "@/lib/api-utils";
import { AuditAction, AuditCategory } from "@/models/AuditLog";
import type { NextRequest } from "next/server";

export async function auditFinancialChange(
  request: NextRequest,
  user: AuthenticatedAccessUser,
  action: AuditAction,
  resourceType: string,
  resourceId: string,
  description: string,
  values?: unknown,
) {
  await auditService.logEvent(
    {
      category: AuditCategory.FINANCIAL_MANAGEMENT,
      action,
      description,
      resourceType,
      resourceId,
      newValues: values as Record<string, unknown> | undefined,
      tags: ["financial", resourceType],
    },
    auditService.extractContextFromRequest(request, user),
  );
}
