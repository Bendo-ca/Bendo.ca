import {
  AuditLog,
  CommunicationLog,
  Invoice,
  Lease,
  Payment,
  Property,
  PropertyValuationRun,
  QuebecFinancialProfile,
  Ticket,
  User,
} from "@/models";
import { AuditSeverity } from "@/models/AuditLog";
import { UserRole } from "@/types";

type CountItem = {
  label: string;
  count: number;
  href?: string;
  severity?: "info" | "warning" | "critical";
};

type RecentAuditItem = {
  id: string;
  actor: string;
  role?: string;
  action: string;
  category: string;
  description: string;
  severity: string;
  target?: string;
  timestamp: string;
};

export interface AdminOversightResponse {
  generatedAt: string;
  totals: {
    tenants: number;
    landlords: number;
    admins: number;
    properties: number;
    leases: number;
    openTickets: number;
    overdueInvoices: number;
    highRiskAuditEvents: number;
  };
  activity: {
    recent: RecentAuditItem[];
    bySeverity: CountItem[];
    byCategory: CountItem[];
  };
  security: {
    inactiveUsers: number;
    usersWithoutRecentLogin: number;
    failedLoginsLast7Days: number;
    suspiciousEventsLast30Days: number;
    highSeverityLast30Days: number;
    lockedOrBlockedUsers: number;
  };
  portfolio: {
    byStatus: CountItem[];
    dataQuality: CountItem[];
  };
  financials: {
    overdueInvoices: number;
    unpaidPayments: number;
    valuationRunsLast30Days: number;
    valuationExportsLast30Days: number;
  };
  compliance: {
    quebecProfiles: number;
    rl31ReadyProfiles: number;
    profilesMissingTaxClassification: number;
    renewalNoticeEventsLast90Days: number;
  };
  communications: {
    messagesLast30Days: number;
    failedMessagesLast30Days: number;
    openTicketsByPriority: CountItem[];
  };
}

const now = () => new Date();

function daysAgo(days: number): Date {
  return new Date(now().getTime() - days * 24 * 60 * 60 * 1000);
}

function idOf(value: any): string {
  return value?._id?.toString?.() ?? value?.id?.toString?.() ?? "";
}

function nameOf(user: any): string {
  if (!user) return "System";
  return (
    `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() ||
    user.email ||
    "Unknown user"
  );
}

function countRows(rows: Array<{ _id: string; count: number }>): CountItem[] {
  return rows.map((row) => ({
    label: row._id || "unknown",
    count: Number(row.count || 0),
  }));
}

export async function getAdminOversightData(): Promise<AdminOversightResponse> {
  const today = now();
  const last7Days = daysAgo(7);
  const last30Days = daysAgo(30);
  const last90Days = daysAgo(90);
  const staleLoginCutoff = daysAgo(60);

  const activeUserMatch = { deletedAt: null };
  const propertyMatch = { deletedAt: null };

  const [
    tenants,
    landlords,
    admins,
    properties,
    leases,
    openTickets,
    overdueInvoices,
    highRiskAuditEvents,
    recentAuditRaw,
    auditBySeverityRaw,
    auditByCategoryRaw,
    inactiveUsers,
    usersWithoutRecentLogin,
    failedLoginsLast7Days,
    suspiciousEventsLast30Days,
    highSeverityLast30Days,
    lockedOrBlockedUsers,
    propertyStatusRaw,
    propertiesWithoutUnits,
    propertiesMissingAddress,
    unitsWithoutRentRaw,
    leasesWithoutTenant,
    leasesWithoutProperty,
    unpaidPayments,
    valuationRunsLast30Days,
    valuationExportsLast30Days,
    quebecProfiles,
    rl31ReadyProfiles,
    profilesMissingTaxClassification,
    renewalNoticeEventsLast90Days,
    messagesLast30Days,
    failedMessagesLast30Days,
    openTicketsByPriorityRaw,
  ] = await Promise.all([
    User.countDocuments({ ...activeUserMatch, role: UserRole.TENANT }),
    User.countDocuments({ ...activeUserMatch, role: UserRole.MANAGER }),
    User.countDocuments({ ...activeUserMatch, role: UserRole.ADMIN }),
    Property.countDocuments(propertyMatch),
    Lease.countDocuments({ deletedAt: null }),
    Ticket.countDocuments({
      deletedAt: null,
      status: { $nin: ["closed", "resolved"] },
    }),
    Invoice.countDocuments({
      deletedAt: null,
      status: { $in: ["overdue", "partially_paid"] },
    }),
    AuditLog.countDocuments({
      severity: { $in: [AuditSeverity.HIGH, AuditSeverity.CRITICAL] },
      timestamp: { $gte: last30Days },
    }),
    AuditLog.find({})
      .sort({ timestamp: -1 })
      .limit(20)
      .populate("userId", "firstName lastName email role")
      .lean(),
    AuditLog.aggregate([
      { $match: { timestamp: { $gte: last30Days } } },
      { $group: { _id: "$severity", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    AuditLog.aggregate([
      { $match: { timestamp: { $gte: last30Days } } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]),
    User.countDocuments({ ...activeUserMatch, isActive: false }),
    User.countDocuments({
      ...activeUserMatch,
      isActive: true,
      $or: [{ lastLogin: { $exists: false } }, { lastLogin: { $lt: staleLoginCutoff } }],
    }),
    AuditLog.countDocuments({
      action: "login_failed",
      timestamp: { $gte: last7Days },
    }),
    AuditLog.countDocuments({
      $or: [{ action: "suspicious_activity" }, { tags: "security" }],
      timestamp: { $gte: last30Days },
    }),
    AuditLog.countDocuments({
      severity: { $in: [AuditSeverity.HIGH, AuditSeverity.CRITICAL] },
      timestamp: { $gte: last30Days },
    }),
    User.countDocuments({
      ...activeUserMatch,
      $or: [{ isActive: false }, { isBlocked: true }, { accountLocked: true }],
    }),
    Property.aggregate([
      { $match: propertyMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Property.countDocuments({
      ...propertyMatch,
      $or: [{ units: { $exists: false } }, { units: { $size: 0 } }],
    }),
    Property.countDocuments({
      ...propertyMatch,
      $or: [
        { "address.street": { $in: [null, ""] } },
        { "address.city": { $in: [null, ""] } },
        { "address.province": { $in: [null, ""] } },
        { "address.postalCode": { $in: [null, ""] } },
      ],
    }),
    Property.aggregate([
      { $match: propertyMatch },
      { $unwind: "$units" },
      {
        $match: {
          $or: [
            { "units.rentAmount": { $exists: false } },
            { "units.rentAmount": { $lte: 0 } },
          ],
        },
      },
      { $count: "count" },
    ]),
    Lease.countDocuments({
      deletedAt: null,
      $or: [{ tenantId: { $exists: false } }, { tenantId: null }],
    }),
    Lease.countDocuments({
      deletedAt: null,
      $or: [{ propertyId: { $exists: false } }, { propertyId: null }],
    }),
    Payment.countDocuments({
      deletedAt: null,
      status: { $in: ["pending", "overdue", "failed", "partial"] },
    }),
    PropertyValuationRun.countDocuments({ createdAt: { $gte: last30Days } }),
    AuditLog.countDocuments({
      resourceType: "property_valuation",
      action: { $in: ["bulk_export", "read"] },
      timestamp: { $gte: last30Days },
    }),
    QuebecFinancialProfile.countDocuments({}),
    QuebecFinancialProfile.countDocuments({
      taxClass: { $nin: ["needs_review", null, ""] },
    }),
    QuebecFinancialProfile.countDocuments({
      $or: [
        { gstQstRegistrationStatus: { $exists: false } },
        { gstQstRegistrationStatus: null },
        { gstQstRegistrationStatus: "" },
        { gstQstRegistrationStatus: "needs_review" },
      ],
    }),
    AuditLog.countDocuments({
      category: "compliance",
      $or: [{ tags: "renewal" }, { description: /renewal/i }],
      timestamp: { $gte: last90Days },
    }),
    CommunicationLog.countDocuments({ createdAt: { $gte: last30Days } }),
    CommunicationLog.countDocuments({
      createdAt: { $gte: last30Days },
      status: { $in: ["failed", "bounced", "rejected"] },
    }),
    Ticket.aggregate([
      {
        $match: {
          deletedAt: null,
          status: { $nin: ["closed", "resolved"] },
        },
      },
      { $group: { _id: "$priority", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  return {
    generatedAt: today.toISOString(),
    totals: {
      tenants,
      landlords,
      admins,
      properties,
      leases,
      openTickets,
      overdueInvoices,
      highRiskAuditEvents,
    },
    activity: {
      recent: (recentAuditRaw || []).map((log: any) => ({
        id: idOf(log),
        actor: nameOf(log.userId),
        role: log.userRole || log.userId?.role,
        action: log.action,
        category: log.category,
        description: log.description,
        severity: log.severity,
        target: log.resourceName || log.resourceType,
        timestamp: new Date(log.timestamp || log.createdAt).toISOString(),
      })),
      bySeverity: countRows(auditBySeverityRaw as any),
      byCategory: countRows(auditByCategoryRaw as any),
    },
    security: {
      inactiveUsers,
      usersWithoutRecentLogin,
      failedLoginsLast7Days,
      suspiciousEventsLast30Days,
      highSeverityLast30Days,
      lockedOrBlockedUsers,
    },
    portfolio: {
      byStatus: countRows(propertyStatusRaw as any),
      dataQuality: [
        {
          label: "Properties without units",
          count: propertiesWithoutUnits,
          href: "/dashboard/properties",
          severity: propertiesWithoutUnits ? "warning" : "info",
        },
        {
          label: "Properties missing Quebec address fields",
          count: propertiesMissingAddress,
          href: "/dashboard/properties",
          severity: propertiesMissingAddress ? "warning" : "info",
        },
        {
          label: "Units without rent amount",
          count: Number(unitsWithoutRentRaw?.[0]?.count || 0),
          href: "/dashboard/properties/units",
          severity: unitsWithoutRentRaw?.[0]?.count ? "warning" : "info",
        },
        {
          label: "Leases without tenant",
          count: leasesWithoutTenant,
          href: "/dashboard/leases",
          severity: leasesWithoutTenant ? "critical" : "info",
        },
        {
          label: "Leases without property",
          count: leasesWithoutProperty,
          href: "/dashboard/leases",
          severity: leasesWithoutProperty ? "critical" : "info",
        },
      ],
    },
    financials: {
      overdueInvoices,
      unpaidPayments,
      valuationRunsLast30Days,
      valuationExportsLast30Days,
    },
    compliance: {
      quebecProfiles,
      rl31ReadyProfiles,
      profilesMissingTaxClassification,
      renewalNoticeEventsLast90Days,
    },
    communications: {
      messagesLast30Days,
      failedMessagesLast30Days,
      openTicketsByPriority: countRows(openTicketsByPriorityRaw as any),
    },
  };
}
