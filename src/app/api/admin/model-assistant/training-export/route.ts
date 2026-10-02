import { NextRequest } from "next/server";
import { AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { ModelAssistantTrainingTurn } from "@/models";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory, AuditSeverity } from "@/models/AuditLog";

export const GET = withPermissionAndDB("data_export")(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const includeUnapproved = searchParams.get("includeUnapproved") === "true";
  const limit = Math.min(Number(searchParams.get("limit") || 5000), 10000);
  const query: Record<string, unknown> = includeUnapproved
    ? { trainingAllowed: true }
    : { trainingAllowed: true, "labels.approvedForTraining": true };

  const rows = await ModelAssistantTrainingTurn.find(query)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  await auditService.logEvent(
    {
      category: AuditCategory.DATA_EXPORT,
      action: AuditAction.BULK_EXPORT,
      severity: AuditSeverity.HIGH,
      description: "Exported Bendo AI training turns",
      details: { rowCount: rows.length, includeUnapproved },
      tags: ["model_assistant", "training_export"],
    },
    auditService.extractContextFromRequest(request, user),
  );

  const jsonl = rows
    .map((row: any) =>
      JSON.stringify({
        id: row._id?.toString(),
        schema_version: row.schemaVersion,
        feature: row.feature,
        locale: row.locale,
        messages: row.messages,
        tools: row.tools,
        labels: row.labels,
        metadata: row.metadata,
      }),
    )
    .join("\n");

  return new Response(jsonl, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Content-Disposition": `attachment; filename="bendo-ai-training-${new Date()
        .toISOString()
        .slice(0, 10)}.jsonl"`,
    },
  });
});
