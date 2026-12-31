/* eslint-disable @typescript-eslint/no-explicit-any -- Mongoose models are resolved dynamically here */
/**
 * Bendo - Owner data isolation
 *
 * Rule: the administrator sees everything. An owner (system role "manager")
 * sees only what is tied to the properties where they are `ownerId` or
 * `managerId`: those properties, their units, leases, invoices, payments,
 * maintenance requests, applications and the tenants linked to them.
 *
 * Custom staff roles (leasing agents and so on) keep their current company-wide
 * behaviour, and tenants keep their own existing own-data filters.
 *
 * Three layers use this module (all enforced from `withAccessAndDB`):
 *  1. a path allow-list: an owner can only reach API areas that are either
 *     scoped below or hold only the caller's own data. Everything else
 *     (accounting, financial analytics, user directory, company settings...)
 *     answers 403 until it is scoped;
 *  2. a by-id guard: `/api/<entity>/<id>...` is refused (404) when the record
 *     belongs to another owner, whatever the HTTP method;
 *  3. a body guard: `propertyId` / `leaseId` / `invoiceId` in a JSON body must
 *     point at one of the owner's records.
 * List routes then add their own filter with `ownerPropertyFilter` and friends.
 */

import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { UserRole } from "@/types";

/** What `withAccessAndDB` hands to handlers for an owner. Null/absent = unrestricted. */
export interface OwnerScope {
  userId: string;
  propertyIds: Types.ObjectId[];
  propertyIdSet: Set<string>;
}

interface ScopeSubject {
  id: string;
  systemRole: UserRole | string | null;
  isAdmin: boolean;
  ownerScope?: OwnerScope | null;
}

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

/** Strict check: Types.ObjectId.isValid also accepts any 12-character string. */
function isObjectIdString(value: unknown): boolean {
  return OBJECT_ID_PATTERN.test(String(value));
}

/** Owners are the `manager` system role that is not an administrator. */
export function isOwnerScoped(
  user: Pick<ScopeSubject, "systemRole" | "isAdmin">
): boolean {
  return !user.isAdmin && user.systemRole === UserRole.MANAGER;
}

export async function loadOwnerScope(userId: string): Promise<OwnerScope> {
  // SQL-only identities have no implicit legacy MongoDB ownership.
  if (!Types.ObjectId.isValid(userId)) return { userId, propertyIds: [], propertyIdSet: new Set() };
  const { Property } = await import("@/models");
  const owner = new Types.ObjectId(userId);
  const rows = await Property.find({
    deletedAt: null,
    $or: [{ ownerId: owner }, { managerId: owner }],
  })
    .select("_id")
    .lean();
  const propertyIds = rows.map((row: any) => row._id as Types.ObjectId);
  return {
    userId,
    propertyIds,
    propertyIdSet: new Set(propertyIds.map((id) => String(id))),
  };
}

/** Filter fragment for a collection that carries a property reference. */
export function ownerPropertyFilter(
  user: ScopeSubject,
  field = "propertyId"
): Record<string, unknown> {
  if (!user.ownerScope) return {};
  return { [field]: { $in: user.ownerScope.propertyIds } };
}

/** Combines an existing query with the owner's property filter. */
export function withOwnerScope<T extends Record<string, any>>(
  user: ScopeSubject,
  query: T,
  field = "propertyId"
  ): T | { $and: any[] } {
  if (!user.ownerScope) return query;
  return { $and: [query, ownerPropertyFilter(user, field)] };
}

export function ownsProperty(
  user: ScopeSubject,
  propertyId: unknown
): boolean {
  if (!user.ownerScope) return true;
  if (!propertyId) return false;
  const raw =
    typeof propertyId === "object" && propertyId !== null && "_id" in propertyId
      ? (propertyId as { _id: unknown })._id
      : propertyId;
  return user.ownerScope.propertyIdSet.has(String(raw));
}

/**
 * Tenants an owner may see: people with a lease or an application on one of
 * their properties, tenants they created themselves, and people they invited.
 * Returns null for unrestricted callers.
 */
export async function loadOwnerTenantIds(
  user: ScopeSubject
): Promise<Types.ObjectId[] | null> {
  if (!user.ownerScope) return null;
  if (!Types.ObjectId.isValid(user.id)) return [];
  const { Lease, Application, User, InvitationToken } = await import(
    "@/models"
  );
  const propertyIds = user.ownerScope.propertyIds;
  const me = new Types.ObjectId(user.id);

  const [leases, applications, created, invitations] = await Promise.all([
    propertyIds.length
      ? Lease.find({ propertyId: { $in: propertyIds } })
          .select("tenantId")
          .lean()
      : [],
    propertyIds.length
      ? Application.find({ propertyId: { $in: propertyIds } })
          .select("applicantId")
          .lean()
      : [],
    User.find({ createdBy: me }).select("_id").lean(),
    InvitationToken.find({ invitedBy: me, type: "tenant_invitation" })
      .select("email")
      .lean(),
  ]);

  const emails = invitations
    .map((invitation: any) => String(invitation.email ?? "").toLowerCase())
    .filter(Boolean);
  const invited = emails.length
    ? await User.find({ email: { $in: emails } })
        .select("_id")
        .lean()
    : [];

  const ids = new Map<string, Types.ObjectId>();
  const add = (value: unknown) => {
    if (!value) return;
    const key = String(value);
    if (isObjectIdString(key) && !ids.has(key)) {
      ids.set(key, new Types.ObjectId(key));
    }
  };
  leases.forEach((lease: any) => add(lease.tenantId));
  applications.forEach((application: any) => add(application.applicantId));
  created.forEach((row: any) => add(row._id));
  invited.forEach((row: any) => add(row._id));
  return [...ids.values()];
}

// ---------------------------------------------------------------------------
// Layer 1: which API areas an owner may reach at all
// ---------------------------------------------------------------------------

interface OwnerAllowRule {
  prefix: string;
  /** Restrict to these methods; absent means every method. */
  methods?: string[];
  /** Match the path itself only, not what sits under it. */
  exact?: boolean;
}

const OWNER_ALLOWED: OwnerAllowRule[] = [
  // Scoped to the owner's properties (list filters + by-id and body guards).
  { prefix: "/api/properties" },
  { prefix: "/api/units" },
  { prefix: "/api/leases" },
  { prefix: "/api/tenants" },
  { prefix: "/api/invoices" },
  { prefix: "/api/payments" },
  { prefix: "/api/maintenance" },
  { prefix: "/api/applications" },
  { prefix: "/api/inspections" },
  { prefix: "/api/security-deposits" },
  { prefix: "/api/tickets" },
  { prefix: "/api/dashboard" },
  { prefix: "/api/conversations" },
  { prefix: "/api/messages" },
  { prefix: "/api/calendar" },
  // The caller's own data and shared plumbing.
  { prefix: "/api/auth" },
  { prefix: "/api/user" },
  { prefix: "/api/sessions" },
  { prefix: "/api/notifications" },
  { prefix: "/api/push" },
  { prefix: "/api/sidebar" },
  { prefix: "/api/upload" },
  { prefix: "/api/branding" },
  { prefix: "/api/maps" },
  { prefix: "/api/health" },
  { prefix: "/api/errors" },
  { prefix: "/api/feedback" },
  { prefix: "/api/leasing" },
  // The workspace handler verifies organization membership for every selection.
  { prefix: "/api/workspace", exact: true, methods: ["GET", "POST"] },
  { prefix: "/api/onboarding", exact: true, methods: ["GET", "POST"] },
  // Les routes des secteurs vérifient elles-mêmes l'appartenance à l'organisation, le secteur, l'abonnement et le rôle
  // (voir lib/platform/sector-access-server.ts) ; leurs données n'ont aucun lien avec les propriétés historiques.
  { prefix: "/api/sectors" },
  // Portefeuille unifié (lecture seule) : le chargeur applique lui-même le filtre de propriétaire et l'accès aux secteurs.
  { prefix: "/api/portfolio", methods: ["GET", "HEAD"] },
  { prefix: "/api/settings/profile" },
  { prefix: "/api/settings/display" },
  { prefix: "/api/settings/notifications" },
  { prefix: "/api/settings/privacy" },
  { prefix: "/api/settings/security" },
  { prefix: "/api/announcements", methods: ["GET", "HEAD"] },
  // Read-only directory, narrowed to the owner's own contacts (see users route).
  { prefix: "/api/users", methods: ["GET", "HEAD"] },
  // Read-only reference data the interface loads for every signed-in user.
  { prefix: "/api/roles", methods: ["GET", "HEAD"] },
  { prefix: "/api/settings/company-info", methods: ["GET", "HEAD"] },
  { prefix: "/api/settings/property-configuration", methods: ["GET", "HEAD"] },
  { prefix: "/api/rental-intelligence", methods: ["GET", "HEAD"] },
  // Financial performance. Every route already limits itself to the
  // properties the caller owns or manages (resolvePropertyScope); owners read
  // all of it, and write only to the parts that belong to one property.
  // Shared settings (categories, company settings, exchange rates), bank
  // links, recurring generation across the company stay read-only or closed.
  { prefix: "/api/financial-performance", methods: ["GET", "HEAD"] },
  ...[
    "transactions",
    "budgets",
    "capital-projects",
    "cash-accounts",
    "mortgages",
    "unit-rent-history",
    "vendors",
    "bank-transactions",
    "property-valuation",
    "quebec-toolkit",
  ].map((area) => ({
    prefix: `/api/financial-performance/${area}`,
    methods: ["POST", "PUT", "PATCH", "DELETE"],
  })),
  {
    prefix: "/api/financial-performance/recurring",
    methods: ["POST", "PUT", "PATCH", "DELETE"],
    exact: true,
  },
  // Accounting screens and reports built on the same property scope.
  { prefix: "/api/accounting/expenses" },
  { prefix: "/api/accounting/revenues", methods: ["GET", "HEAD"] },
  { prefix: "/api/accounting/transactions", methods: ["GET", "HEAD"] },
  { prefix: "/api/reports/financial", methods: ["GET", "HEAD"] },
];

export function isPathAllowedForOwner(
  pathname: string,
  method: string
): boolean {
  const upper = method.toUpperCase();
  return OWNER_ALLOWED.some((rule) => {
    const matchesPath =
      pathname === rule.prefix ||
      (!rule.exact && pathname.startsWith(`${rule.prefix}/`));
    return matchesPath && (!rule.methods || rule.methods.includes(upper));
  });
}

// ---------------------------------------------------------------------------
// Layers 2 and 3: by-id guard and body guard
// ---------------------------------------------------------------------------

type PropertyOf = (id: Types.ObjectId) => Promise<unknown | undefined>;

/** Non-id sub-paths that live under an entity prefix. */
const NON_ID_SEGMENTS = new Set([
  "stats",
  "statistics",
  "summary",
  "options",
  "config",
  "active",
  "bulk",
  "bulk-status",
  "bulk-assign",
  "late-fees",
  "email",
  "invite",
  "emergency",
  "record",
  "webhook",
  "create-intent",
  "status",
  "simulator",
  "available",
]);

async function propertyOfModel(
  modelName: string,
  id: Types.ObjectId,
  field = "propertyId"
): Promise<unknown | undefined> {
  const models = (await import("@/models")) as unknown as Record<string, any>;
  const model = models[modelName];
  if (!model) return undefined;
  const doc = await model.findById(id).select(field).lean();
  if (!doc) return undefined;
  return doc[field] ?? null;
}

const ENTITY_PROPERTY_RESOLVERS: Record<string, PropertyOf> = {
  leases: (id) => propertyOfModel("Lease", id),
  invoices: (id) => propertyOfModel("Invoice", id),
  payments: (id) => propertyOfModel("Payment", id),
  maintenance: (id) => propertyOfModel("MaintenanceRequest", id),
  applications: (id) => propertyOfModel("Application", id),
  inspections: (id) => propertyOfModel("Inspection", id),
  "security-deposits": (id) => propertyOfModel("SecurityDeposit", id),
  tickets: (id) => propertyOfModel("Ticket", id),
};

const notFound = (what: string) =>
  NextResponse.json(
    { success: false, error: `${what} not found` },
    { status: 404 }
  );

const forbidden = () =>
  NextResponse.json(
    { success: false, error: "Insufficient permissions" },
    { status: 403 }
  );

async function ownsLease(user: ScopeSubject, leaseId: unknown) {
  if (!isObjectIdString(leaseId)) return true; // validation elsewhere
  const propertyId = await ENTITY_PROPERTY_RESOLVERS.leases(
    new Types.ObjectId(String(leaseId))
  );
  return propertyId === undefined || ownsProperty(user, propertyId);
}

async function ownsInvoice(user: ScopeSubject, invoiceId: unknown) {
  if (!isObjectIdString(invoiceId)) return true;
  const propertyId = await ENTITY_PROPERTY_RESOLVERS.invoices(
    new Types.ObjectId(String(invoiceId))
  );
  return propertyId === undefined || ownsProperty(user, propertyId);
}

async function ownsPayment(user: ScopeSubject, paymentId: unknown) {
  if (!isObjectIdString(paymentId)) return true;
  const propertyId = await ENTITY_PROPERTY_RESOLVERS.payments(
    new Types.ObjectId(String(paymentId))
  );
  return propertyId === undefined || ownsProperty(user, propertyId);
}

const BULK_KEY_ENTITY: Record<string, string | null> = {
  propertyIds: "properties",
  leaseIds: "leases",
  tenantIds: "tenants",
  invoiceIds: "invoices",
  paymentIds: "payments",
  requestIds: "maintenance",
  maintenanceIds: "maintenance",
  applicationIds: "applications",
  inspectionIds: "inspections",
  // "ids" takes its entity from the URL path.
  ids: null,
};

/** Single-record references in a body: key -> entity. */
const SINGLE_KEY_ENTITY: Record<string, string> = {
  requestId: "maintenance",
  maintenanceRequestId: "maintenance",
  applicationId: "applications",
  inspectionId: "inspections",
  securityDepositId: "security-deposits",
};

/** True when every id in the list belongs to the owner (unknown ids pass: the handler 404s them). */
async function ownsAllIds(
  user: ScopeSubject,
  entity: string,
  rawIds: unknown[]
): Promise<boolean> {
  const ids = rawIds.map((value) => String(value).trim()).filter(isObjectIdString);
  if (ids.length === 0) return true;

  if (entity === "properties") {
    return ids.every((id) => ownsProperty(user, id));
  }
  if (entity === "tenants") {
    const visible = new Set(
      ((await loadOwnerTenantIds(user)) ?? []).map((value) => String(value))
    );
    return ids.every((id) => visible.has(id));
  }
  const resolver = ENTITY_PROPERTY_RESOLVERS[entity];
  if (!resolver) return true;
  for (const id of ids) {
    const propertyId = await resolver(new Types.ObjectId(id));
    if (propertyId !== undefined && !ownsProperty(user, propertyId)) {
      return false;
    }
  }
  return true;
}

/**
 * Applies the by-id and body guards. Returns a response to send back, or null
 * when the request may continue to the handler.
 */
export async function guardOwnerRequest(
  user: ScopeSubject,
  request: NextRequest
): Promise<NextResponse | null> {
  if (!user.ownerScope) return null;
  const pathname = request.nextUrl.pathname;
  const method = request.method.toUpperCase();

  // Les données des secteurs sont isolées par organisation et non par propriété historique : les identifiants
  // (propertyId, tenantId, leaseId…) y désignent des enregistrements de ce module, pas des propriétés héritées.
  if (pathname === "/api/sectors" || pathname.startsWith("/api/sectors/")) return null;

  // 2. by-id guard
  const segments = pathname.split("/").filter(Boolean); // ["api", entity, id?, ...]
  const entity = segments[1];
  const idSegment = segments[2];

  if (
    entity &&
    idSegment &&
    !NON_ID_SEGMENTS.has(idSegment) &&
    isObjectIdString(idSegment)
  ) {
    const id = new Types.ObjectId(idSegment);

    if (entity === "properties") {
      if (!ownsProperty(user, id)) return notFound("Property");
    } else if (entity === "tenants") {
      const tenantIds = await loadOwnerTenantIds(user);
      const visible = new Set((tenantIds ?? []).map((value) => String(value)));
      if (!visible.has(String(id))) return notFound("Tenant");
    } else if (ENTITY_PROPERTY_RESOLVERS[entity]) {
      const propertyId = await ENTITY_PROPERTY_RESOLVERS[entity](id);
      // Missing record: let the handler answer its usual 404.
      if (propertyId !== undefined && !ownsProperty(user, propertyId)) {
        return notFound("Record");
      }
    }
  }

  // 2c. user directory: /api/users/<id>[/...]
  if (entity === "users" && idSegment && isObjectIdString(idSegment)) {
    if (idSegment !== user.id) {
      const { User } = await import("@/models");
      const { resolveAccessProfile } = await import("@/lib/server-permissions");
      const target: any = await User.findById(idSegment).select("role").lean();
      if (target) {
        const access = await resolveAccessProfile(target.role);
        let visible: boolean;
        if (access.isAdmin) {
          visible = true;
        } else if (access.isTenant) {
          const tenantIds = new Set(
            ((await loadOwnerTenantIds(user)) ?? []).map((value) =>
              String(value)
            )
          );
          visible = tenantIds.has(idSegment);
        } else {
          // Other owners are off limits; custom staff accounts are not owners.
          visible = access.systemRole !== UserRole.MANAGER;
        }
        if (!visible) return notFound("User");
      }
    }
  }

  // 2a. calendar events: /api/calendar/events/<id>
  if (
    entity === "calendar" &&
    idSegment === "events" &&
    segments[3] &&
    isObjectIdString(segments[3])
  ) {
    const { Event } = await import("@/models");
    const event: any = await Event.findById(segments[3])
      .select("organizer createdBy attendees propertyId")
      .lean();
    if (event) {
      const me = user.id;
      const involved =
        String(event.organizer) === me ||
        String(event.createdBy) === me ||
        (event.attendees ?? []).some(
          (attendee: any) => String(attendee?.userId) === me
        ) ||
        (event.propertyId && ownsProperty(user, event.propertyId));
      if (!involved) return notFound("Event");
    }
  }

  // 2b. bulk operations: ?ids=a,b,c on the URL
  const queryIds = request.nextUrl.searchParams.get("ids");
  if (queryIds && entity) {
    if (!(await ownsAllIds(user, entity, queryIds.split(",")))) {
      return notFound("Record");
    }
  }

  // 3. body guard for writes that name a property, lease or invoice
  if (
    method !== "GET" &&
    method !== "HEAD" &&
    (request.headers.get("content-type") ?? "").includes("application/json")
  ) {
    let body: unknown = null;
    try {
      body = await request.clone().json();
    } catch {
      body = null;
    }
    const items = Array.isArray(body) ? body : [body];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      if (record.propertyId && !ownsProperty(user, record.propertyId)) {
        return notFound("Property");
      }
      if (record.leaseId && !(await ownsLease(user, record.leaseId))) {
        return notFound("Lease");
      }
      if (record.invoiceId && !(await ownsInvoice(user, record.invoiceId))) {
        return notFound("Invoice");
      }
      if (record.paymentId && !(await ownsPayment(user, record.paymentId))) {
        return notFound("Payment");
      }
      if (
        record.specificInvoiceId &&
        !(await ownsInvoice(user, record.specificInvoiceId))
      ) {
        return notFound("Invoice");
      }
      if (
        record.tenantId &&
        entity !== "tenants" &&
        !(await ownsAllIds(user, "tenants", [record.tenantId]))
      ) {
        return notFound("Tenant");
      }
      for (const [key, mappedEntity] of Object.entries(SINGLE_KEY_ENTITY)) {
        const value = record[key];
        if (value && !(await ownsAllIds(user, mappedEntity, [value]))) {
          return notFound("Record");
        }
      }
      for (const [key, mappedEntity] of Object.entries(BULK_KEY_ENTITY)) {
        const value = record[key];
        if (!Array.isArray(value)) continue;
        const target = mappedEntity ?? entity;
        if (target && !(await ownsAllIds(user, target, value))) {
          return notFound("Record");
        }
      }
    }
  }

  return null;
}

export { forbidden as ownerForbiddenResponse };

/**
 * Same guards for routes that resolve the session themselves instead of going
 * through `withAccessAndDB` (the payment-provider routes under
 * `/api/invoices/[id]/*` and `/api/payments/[id]/*`).
 */
export async function guardOwnerSession(
  sessionUser: { id: string },
  accessProfile: { systemRole: UserRole | string | null; isAdmin: boolean },
  request: NextRequest
): Promise<NextResponse | null> {
  const subject: ScopeSubject = {
    id: sessionUser.id,
    systemRole: accessProfile.systemRole,
    isAdmin: accessProfile.isAdmin,
  };
  if (!isOwnerScoped(subject)) return null;
  subject.ownerScope = await loadOwnerScope(sessionUser.id);
  return guardOwnerRequest(subject, request);
}

/** `{ _id: { $in: tenantIds } }` for an owner, `{}` for everyone else. */
export async function ownerTenantFilter(
  user: ScopeSubject
): Promise<Record<string, unknown>> {
  const ids = await loadOwnerTenantIds(user);
  return ids ? { _id: { $in: ids } } : {};
}

/** Combines a tenant query with the owner's tenant filter (applied last). */
export async function withOwnerTenants<T extends Record<string, any>>(
  user: ScopeSubject,
  query: T
  ): Promise<T | { $and: any[] }> {
  if (!user.ownerScope) return query;
  return { $and: [query, await ownerTenantFilter(user)] };
}

/**
 * Owners may only start conversations with administrators and their own
 * tenants. Returns true when every given account is an allowed contact.
 */
export async function ownerMayContactAll(
  user: ScopeSubject,
  targets: Array<{ _id: unknown; role?: string | null }>
): Promise<boolean> {
  if (!user.ownerScope) return true;
  const { isAdminRole } = await import("@/lib/permissions-manager");
  const tenantIds = new Set(
    ((await loadOwnerTenantIds(user)) ?? []).map((value) => String(value))
  );
  return targets.every(
    (target) =>
      String(target._id) === user.id ||
      isAdminRole(target.role) ||
      tenantIds.has(String(target._id))
  );
}
