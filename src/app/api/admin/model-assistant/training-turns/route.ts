import { NextRequest } from "next/server";
import {
  createErrorResponse,
  createSuccessResponse,
  AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { ModelAssistantTrainingTurn } from "@/models";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory, AuditSeverity } from "@/models/AuditLog";

export const GET = withPermissionAndDB("audit_logs")(async (_user: AuthenticatedAccessUser, request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "pending";
  const query: Record<string, unknown> = {};
  if (status === "training") query.trainingAllowed = true;
  if (status === "approved") query["labels.approvedForTraining"] = true;
  if (status === "pending") query["labels.reviewed"] = false;

  const turns = await ModelAssistantTrainingTurn.find(query)
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  return createSuccessResponse({ turns });
});

export const PATCH = withPermissionAndDB("audit_logs")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const body = await request.json().catch(() => null);
  const ids = Array.isArray(body?.ids) ? body.ids.filter(Boolean) : [];
  if (!ids.length) return createErrorResponse("At least one training turn id is required", 400);

  const update: Record<string, unknown> = {
    "labels.reviewed": true,
  };
  if (typeof body.approvedForTraining === "boolean") {
    update["labels.approvedForTraining"] = body.approvedForTraining;
  }
  if (["good", "bad", "needs_review"].includes(body.quality)) {
    update["labels.quality"] = body.quality;
  }
  if (typeof body.notes === "string") {
    update["labels.notes"] = body.notes.slice(0, 2000);
  }

  const result = await ModelAssistantTrainingTurn.updateMany(
    { _id: { $in: ids } },
    { $set: update },
  );

  await auditService.logEvent(
    {
      category: AuditCategory.COMPLIANCE,
      action: AuditAction.UPDATE,
      severity: AuditSeverity.MEDIUM,
      description: `Reviewed ${result.modifiedCount} Bendo AI training turn(s)`,
      details: { ids, update },
      tags: ["model_assistant", "training_review"],
    },
    auditService.extractContextFromRequest(request, user),
  );

  return createSuccessResponse({ modifiedCount: result.modifiedCount });
});

export const DELETE = withPermissionAndDB("data_export")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const body = await request.json().catch(() => null);
  const ids = Array.isArray(body?.ids) ? body.ids.filter(Boolean) : [];
  const olderThanDays = Number(body?.olderThanDays || 0);

  const query: Record<string, unknown> = {};
  if (ids.length) {
    query._id = { $in: ids };
  } else if (Number.isFinite(olderThanDays) && olderThanDays > 0) {
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
    query.createdAt = { $lt: cutoff };
    query["labels.approvedForTraining"] = { $ne: true };
  } else {
    return createErrorResponse("Provide ids or olderThanDays", 400);
  }

  const result = await ModelAssistantTrainingTurn.deleteMany(query);
  await auditService.logEvent(
    {
      category: AuditCategory.COMPLIANCE,
      action: AuditAction.DELETE,
      severity: AuditSeverity.HIGH,
      description: `Deleted ${result.deletedCount} Bendo AI training turn(s)`,
      details: { ids, olderThanDays, deletedCount: result.deletedCount },
      tags: ["model_assistant", "training_delete"],
    },
    auditService.extractContextFromRequest(request, user),
  );

  return createSuccessResponse({ deletedCount: result.deletedCount });
});
