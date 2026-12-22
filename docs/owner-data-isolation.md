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

## Financial screens

Financial performance, accounting and reports are open to owners and limited to their properties. The financial module restricts non-administrators to the properties they own or manage (`resolvePropertyScope`); the routes that did not do this yet were scoped as part of this work:

- `/api/accounting/transactions` and `/api/reports/financial` filter by the owner's properties; a `propertyId` that is not theirs answers `404`.
- `/api/financial-performance/vendors` lists only the vendors the owner entered.
- `/api/accounting/expenses` returns `403`/`404` (not `500`) when a property is not the caller's.

Owners can read all of `/api/financial-performance/*`, and write to the parts that belong to one property (transactions, budgets, mortgages, capital projects, cash accounts, unit rent history, vendors, bank transactions, property valuation, Quebec toolkit, recurring entries). Shared items are read-only for them: categories, company financial settings and exchange rates. Generating recurring entries for the whole company and linking bank accounts stay closed.

## Closed to owners

These return `403` for owners (the sidebar hides the matching entries):

- `/api/admin/*`, `/api/audit/*`, `/api/backups/*`, `/api/approvals`
- `/api/inquiries/*` (leads from the public contact form, which belong to the company), `/api/communications`, `/api/media`, `/api/configuration`
- company settings under `/api/settings/*` other than the owner's own profile, display, notifications, privacy and security
- writing to `/api/users`, `/api/roles`, `/api/announcements`

Read-only for owners: `/api/users` (themselves, administrators, custom staff and their own tenants), `/api/roles`, `/api/announcements`, company info and property configuration.

## Tests

- `src/lib/tests/owner-scope-algorithms.test.ts`: the scope rule, the allow-list and the query builders.
- `scripts/e2e-journey.mjs`, step 9: two real owners, every list, statistic, direct id access and write attempt compared against the other owner's data; the administrator still sees everything.

## Known limits

- The demo account `maintenance@bendo.ca` has the `manager` role but owns no property, so it sees empty lists. Give it a custom staff role if a technician view is needed.
- Custom staff roles are company-wide by design (they are Bendo employees). Only an administrator can create users or roles; owners cannot. Leasing agents invited by an owner have their own `leasing_agent` role, limited by their property assignments.
- A calendar event can still name any user's email as an attendee; it reveals only that the account exists.
