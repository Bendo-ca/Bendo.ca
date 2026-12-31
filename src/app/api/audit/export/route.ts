import { NextRequest } from "next/server";
import { AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import AuditLog from "@/models/AuditLog";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory, AuditSeverity } from "@/models/AuditLog";

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const GET = withPermissionAndDB("audit_logs")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    const { searchParams } = new URL(request.url);
    const query: Record<string, any> = {};

    for (const key of ["category", "action", "severity", "userId", "resourceType"]) {
      const value = searchParams.get(key);
      if (value) query[key === "userId" && !/^[a-f0-9]{24}$/i.test(value) ? "authUserId" : key] = value;
    }

    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    if (startDate || endDate) {
      query.timestamp = {};
      if (startDate) query.timestamp.$gte = new Date(startDate);
      if (endDate) query.timestamp.$lte = new Date(endDate);
    }

    const logs = await AuditLog.find(query)
      .sort({ timestamp: -1 })
      .limit(5000)
      .populate("userId", "firstName lastName email")
      .populate("impersonatedBy", "firstName lastName email")
      .lean();

    const header = [
      "timestamp",
      "severity",
      "category",
      "action",
      "actor",
      "actorEmail",
      "role",
      "resourceType",
      "resourceName",
      "ipAddress",
      "description",
      "tags",
    ];

    const rows = logs.map((log: any) => {
      const actor =
        `${log.userId?.firstName ?? ""} ${log.userId?.lastName ?? ""}`.trim() ||
        log.userEmail ||
        "System";
      return [
        log.timestamp?.toISOString?.() ?? log.createdAt?.toISOString?.(),
        log.severity,
        log.category,
        log.action,
        actor,
        log.userId?.email ?? log.userEmail,
        log.userRole,
        log.resourceType,
        log.resourceName,
        log.ipAddress,
        log.description,
        Array.isArray(log.tags) ? log.tags.join("|") : "",
      ].map(csvCell).join(",");
    });

    await auditService.logEvent(
      {
        category: AuditCategory.DATA_EXPORT,
        action: AuditAction.BULK_EXPORT,
        severity: AuditSeverity.MEDIUM,
        description: "Exported audit logs",
        details: { rowCount: logs.length, filters: Object.fromEntries(searchParams) },
        tags: ["audit", "export"],
      },
      auditService.extractContextFromRequest(request, user)
    );

    return new Response([header.map(csvCell).join(","), ...rows].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="bendo-audit-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      },
    });
  }
);
