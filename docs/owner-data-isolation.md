# Owner data isolation

Each owner (system role `manager`) sees only what belongs to them. The administrator sees everything.

## The rule

- **Owner**: the `manager` system role, when the account is not an administrator.
- **Their properties**: every property where `ownerId` or `managerId` is the owner's user id.
- **What follows from a property**: its units, leases, invoices, payments, maintenance requests, tickets, applications, inspections and security deposits (all carry a `propertyId`), plus the tenants linked to those properties.
- **Tenants an owner can see**: people with a lease or an application on one of their properties, tenants the owner created (`User.createdBy`), and people the owner invited.
- **Unchanged**: administrators (everything), tenants (their own data, as before), and custom staff roles such as leasing agents (their existing behaviour, including the leasing portal's own assignment rules).

The code lives in `src/lib/owner-scope.ts` and is enforced from `withAccessAndDB` in `src/lib/api-utils.ts`.

## Four layers

1. **Path allow-list.** An owner can only reach API areas that are scoped to their properties or hold their own data. Anything else answers `403`. This is fail-closed: a new `/api/...` area is closed to owners until it is added to `OWNER_ALLOWED`.
2. **By-id guard.** `/api/<entity>/<id>/...` answers `404` when the record's property is not the owner's, for every HTTP method. Covers properties, tenants, leases, invoices, payments, maintenance, applications, inspections, security deposits, tickets, calendar events and the user directory. The payment-provider routes that resolve the session themselves call `guardOwnerSession` for the same check.
3. **Body and bulk guard.** A JSON body (or `?ids=`) naming a `propertyId`, `leaseId`, `invoiceId`, `paymentId`, `tenantId`, `requestId` or a bulk id list must point at the owner's records, otherwise `404`.
4. **List filters.** Each list, statistics and dashboard route adds the owner's filter (`ownerPropertyFilter`, `withOwnerScope`, `ownerTenantFilter`) as the last step, so a `?propertyId=` parameter can never widen it.

Owners also cannot:

- create a property for someone else (`ownerId` and `managerId` are forced to the signed-in owner);
- approve their own account, property or application (administrator only);
- message or add to a conversation anyone but administrators and their own tenants.

## Closed to owners until they are scoped

These return `403` for owners (the sidebar hides the matching entries):

- `/api/financial-performance/*`, `/api/accounting/*`, `/api/reports/*`
- `/api/admin/*`, `/api/audit/*`, `/api/backups/*`, `/api/approvals`
- `/api/inquiries/*`, `/api/communications`, `/api/media`, `/api/configuration`
- company settings under `/api/settings/*` other than the owner's own profile, display, notifications, privacy and security
- writing to `/api/users`, `/api/roles`, `/api/announcements`

Read-only for owners: `/api/users` (themselves, administrators, custom staff and their own tenants), `/api/roles`, `/api/announcements`, company info and property configuration.

## Tests

- `src/lib/tests/owner-scope-algorithms.test.ts`: the scope rule, the allow-list and the query builders.
- `scripts/e2e-journey.mjs`, step 9: two real owners, every list, statistic, direct id access and write attempt compared against the other owner's data; the administrator still sees everything.

## Known limits

- The demo account `maintenance@bendo.ca` has the `manager` role but owns no property, so it sees empty lists. Give it a custom staff role if a technician view is needed.
- Custom staff roles are still company-wide.
