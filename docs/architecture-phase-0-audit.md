# Phase 0 architecture audit

## Confirmed baseline

- **Application:** One Next.js 16 App Router modular monolith with React 19, TypeScript, Tailwind CSS, Radix UI, route handlers, reusable components, and domain services.
- **Operational persistence:** MongoDB/Mongoose is the live domain store for properties (with embedded units), tenants, leases, invoices, payments, maintenance, documents, messaging, finance, and public-site settings.
- **Authentication:** Better Auth sessions and credentials are in MySQL. The Prisma schema reflects that MySQL/auth boundary but is not the complete operational data model.
- **Authorization:** API handlers use `withAccessAndDB`, role/permission resolution in `src/lib/server-permissions.ts`, and existing owner-scoping helpers. The proxy only checks for the presence of a session cookie; sensitive routes retain server-side authorization.
- **Reusable residential modules:** property and unit management, tenants, leases, applications, invoices, payments and provider webhooks, financial reporting, maintenance/work orders, inspections, documents, media, notifications, messaging, audit logs, backups, localization, and settings.
- **Marketplace:** `MARKETPLACE_ENABLED` is server-only and defaults to off. It already preserves internal leasing data and workflows while closing public discovery and application routes.

## Phase 1 design decision

Organization tenancy will be introduced as additive metadata in MongoDB:

1. Organization and membership records establish the long-term tenant boundary.
2. Sector and module entitlement records use stable identifiers and are validated on the server.
3. Legacy records remain unchanged and keep their current authorization behavior until a separately reviewed backfill can assign `organizationId` safely.
4. Workspace selection is not treated as authorization by itself. Future sector routes must verify membership, sector enablement, module entitlement, role permissions, and record organization ownership.

## Risks and follow-up dependencies

- Current owner scope is not organization tenancy; enabling organization filters before backfill would hide valid legacy records or risk cross-tenant behavior.
- Mongoose and Prisma represent different persistence domains. New operational models must follow the Mongoose conventions instead of adding misleading Prisma-only tables.
- Embedded property units must be extended through compatibility layers; they must not be replaced wholesale by a generic-space migration.
- Visibility in the sidebar is not enough for authorization. Sector/module checks must be shared by route handlers and domain services.

## Delivery plan

1. Add catalog, entitlement decision logic, organization/membership models, and tests. No legacy data mutation.
2. Add protected administration endpoints and workspace selection after entitlement rules are covered by tests.
3. Inventory owner-scoped collections; introduce nullable organization references and a reversible, reconciled backfill plan for approval.
4. Enforce organization scope incrementally, then add portfolio/legal-entity/space abstractions.
5. Deliver sector modules independently behind server-enforced entitlements.

## Rollback

The Phase 1 foundation is additive. Its collections and routes can be disabled without deleting or rewriting existing residential data.
