# Bendo architecture audit — Phase 0

## Current architecture

- **Application:** a single Next.js 16 App Router modular monolith, React 19, TypeScript, Tailwind and Radix UI. Route handlers under `src/app/api` are the backend-for-frontend layer; `src/components` is the shared design system and `src/lib/services` contains business services.
- **Operational data:** MongoDB/Mongoose is the active source of truth for properties, embedded units, tenants, leases, invoices, payments, maintenance, documents, messaging, financial performance and public-site content. MySQL supports Better Auth tables. `prisma/schema.prisma` currently describes the MySQL/auth-era core only and is not the operational schema.
- **Authentication and authorization:** Better Auth provides sessions in MySQL. API routes generally use `withRoleAndDB` / `withAccessAndDB`, system and custom-role permissions are resolved in `src/lib/server-permissions.ts`, and owner-scoping is applied by selected handlers. `src/proxy.ts` performs only a session-cookie presence redirect; every sensitive route must retain server-side authorization.
- **Portals:** the management dashboard is under `/dashboard`; the tenant portal and Bendo admin areas already have distinct routes. They share one application shell, auth and component library.
- **Reusable modules already present:** properties/embedded units, tenants, leasing, invoicing, payments (provider registry plus webhooks), finance, maintenance/work orders, inspections, documents/media, messaging, notifications, calendar, audit logs, roles, settings/localization, public-site CMS and listings.

## Marketplace assessment

The marketplace is already feature-flagged through `MARKETPLACE_ENABLED`, defaulting to off. `src/lib/marketplace/policy.ts`, public listing routes, signup copy, public-site settings and selected dashboard links remain coupled to it. Internal property, unit, tenant, lease and vacancy workflows are independent and must be retained. Phase 1 should retain the existing kill switch while progressively replacing public discovery with manager-controlled availability links and syndication adapters.

## Key risks / technical debt

1. The application currently has two persistence domains (MongoDB operational records and MySQL auth records) with no organization identifier on legacy operational records.
2. The Prisma schema can be mistaken for the complete domain model even though production workflows use Mongoose models.
3. Existing owner-scoping is not equivalent to organization tenancy; a safe migration/backfill must precede enforcing organization filters on legacy records.
4. Legacy residential data uses embedded units in property documents. A generic `Space` abstraction must be introduced as an additive compatibility layer rather than replacing units abruptly.
5. Several UI visibility checks are feature/role based; future sector modules must be enforced in route handlers and services, not only hidden in navigation.

## Extension decision

Phase 1 will keep the single Next.js application and add organization/workspace metadata as additive MongoDB collections. No legacy property, financial, auth or payment records are modified in this slice. A server-validated active-workspace cookie establishes a consistent context for subsequent organization-aware APIs. Legacy records remain accessible through current authorization until a separately tested organization-backfill phase is approved.

## Dependency-aware implementation plan

1. **Foundation (current slice):** organization and membership collections; sector and module catalog; server-side membership validation; active-workspace selection; workspace switcher; audit and unit tests.
2. **Controlled migration:** inventory every owner-scoped collection, add nullable `organizationId` with indexes, backfill in batches with reconciliation reports, then enforce organization filtering route by route. No destructive migration.
3. **Core hierarchy:** introduce legal entities, portfolios, buildings and generic spaces alongside existing `Property.units`; dual-read/dual-write only where reconciled.
4. **Onboarding and entitlement administration:** add organization creation/onboarding, sector selection, subscription module entitlements and country-pack configuration.
5. **Residential hardening:** complete data imports, financial integrity, reporting and tenancy-isolation tests before activating commercial features.
6. **Sector delivery:** commercial first, then student housing, senior living, condominiums/industrial, self-storage and hospitality—each independently entitled and behind server-enforced flags.

## Rollback

This slice is additive. Disable the workspace UI/API routes or remove the active-workspace cookie to revert user experience; no legacy data is deleted or rewritten.
