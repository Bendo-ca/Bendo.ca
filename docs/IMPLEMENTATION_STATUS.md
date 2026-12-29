# Bendo implementation status

## Public site and content controls

- The marketing header, footer, company pages, Careers, Contact, Investors, and shared visual assets have been updated.
- Company, resource, and legal pages are editable through the public-site administration screens.
- Careers supports administrator-managed job postings and screenshot-only CV applications.
- Contact captures landlord/property-manager interest and property count.
- Sign-in uses the focused authentication layout without the marketing header or footer.

## Rental applications

- The application flow includes privacy-conscious identity, rental history, payment-reliability, consent, and affordability inputs.
- Affordability output is presented as a transparent risk signal for authorized reviewers; it is not a replacement for a final housing decision.

## Rental Intelligence

- Manual-only CMHC, Statistics Canada, and Montréal boundary import tooling exists under `src/scripts`.
- The import pipeline preserves source provenance, periods, licence information, raw metadata, and idempotency keys.
- Rental Intelligence is feature-flagged, disabled by default, and available only in the authenticated landlord/property-manager dashboard when enabled by an administrator.
- Bendo listing signals and CMHC market baselines remain separately labelled. CMHC figures require an explicit matching CMHC geography code.

## Leasing Agent Portal: current foundation

- Leasing domain records: agencies, agent profiles, scoped assignments, invitations, and applicant workflow state.
- Leasing agents are no longer silently mapped to the full manager role.
- Leasing access is fail-closed: an active profile and a live assignment are required.
- Assignment scope is enforced before leasing listings and applicants are returned.
- Initial leasing routes exist at `/dashboard/leasing`, `/dashboard/leasing/listings`, `/dashboard/leasing/applicants`, and `/dashboard/leasing/viewings`.
- Initial APIs exist for portal identity, scoped listings, safe applicant pipeline data, workflow-stage updates, leasing invitations, and assignment create/revoke.
- Sensitive screening, identity, income, banking, accounting, and payment records are not included in leasing-agent payloads.
- Assignment, invitation, and workflow actions create audit events.

## Leasing work still required

- Complete invitation acceptance and account onboarding for new agents.
- Build viewing appointment CRUD against the existing calendar/event model.
- Build document-request and lease-preparation handoff interfaces.
- Add landlord Leasing Team screens and full admin Leasing Operations screens.
- Add agent-specific sidebar navigation and complete role-safe dashboard metrics.
- Add focused authorization tests, including suspension, cross-property isolation, restricted-document access, and final approval controls.

## Business sectors (multi-sector engine)

- Seven sectors run on a shared engine under `src/lib/sectors`: commercial, condominiums, self-storage, industrial, student housing, senior living (administrative only) and hospitality (experimental). Residential keeps its original screens and routes.
- Every `/api/sectors` request checks membership, sector, subscription, entitlement, role and property scope on the server. Data is filtered by organization and sector on every query.
- Screens: `/dashboard/properties/new` (single "Add a property" entry: pick one of the 8 types; residential goes to the original form, other types open or create the sector workspace within the plan), `/dashboard/sectors` (one card per sector including the original residential, consolidated totals on the Enterprise plan), `/dashboard/sectors/[sector]` (tabs, tools, team) and `/dashboard/admin/organizations` (plan and sector slots, platform administrator only).
- Original residential keeps its own tables and screens; its types now include Quebec forms (duplex, triplex, plex, studio, room) and no longer offer commercial types for new properties.
- Plans are set manually by the platform administrator (admin screen or `set-plan`); billing is not connected.
- Unified portfolio (step 1 of merging residential into the engine, branch `feature/portefeuille-unifie`): read-only pages `/dashboard/portfolio/{properties,occupants,agreements,charges}` and `GET /api/portfolio/[view]` list the original residential and every sector the person can access in one common shape, each row with its sector's vocabulary. Access is enforced on the server (owner scope for residential; membership, plan, module and role per sector). The original residential screens and data are unchanged. Plan for the remaining steps: `docs/portfolio.md`.
- Residential engine foundations (step 2, same branch): a "Residential" profile in the sector engine (Quebec unit types, same lease-status ids as the original residential), the residential sector no longer counts toward the plan's sector limit, and an organization is created automatically for each owner (added to their existing organization if they have one; never for the Bendo administrator or tenants). All of it is behind `RESIDENTIAL_ENGINE_ENABLED` (off by default; nothing changes while off). Creating residential properties still uses the original form until the data copy (step 3); no data is copied or migrated. Details and limits: `docs/portfolio.md` section 3.
- Residential data copy tool (step 3, same branch): `npm run residential:copy` copies each owner's properties, units, tenants, leases and invoices into the engine (one organization per owner). It is a dry run by default (writes nothing); the real copy needs `--apply --backup-done`, never deletes or changes the original data, and can be re-run without duplicates (each copied record keeps its original reference). Legal points (deposits, late fees) are copied as-is and flagged for review; nothing is auto-corrected. Copied records replace their originals in the unified portfolio (one row, never two). Covered by `scripts/e2e-copy-residential.mjs` (run in CI). Details: `docs/portfolio.md` section 3 bis.
- Occupant portal (step 4, same branch): owners click "Invite to the portal" on an occupant of any engine sector (except hospitality); the occupant gets a new account (invitation) or, if the email already has a tenant account, a single-use link to attach it. `/dashboard/portal` ("My spaces") shows only the agreements and charges linked to the signed-in account, across sectors and organizations, and pays them in **simulation only** (503 unless `PAYMENT_PROVIDER=simulated`, one payment per charge even under concurrent requests). Records copied from the original residential screens are neither shown nor payable there (no double payment). See `docs/portfolio.md` section 3 ter.
- Maintenance, inspections and documents in the portfolio (step 5, same branch): three new "All my sectors" views (Maintenance, Inspections, Documents) merge the original screens with the engine's work-order, inspection and document records, with the same owner scoping, search and status filters. `npm run residential:copy` now also copies each owner's maintenance requests, inspections and document records (metadata only: no files, photos, signatures, IP addresses or phone numbers; cancelled inspections stay visible as originals; document statuses are approximated and reported). Nothing is deleted or modified in the original data. Calendar and messages are per-user platform features and need no migration. See `docs/portfolio.md` section 3 quater.
- Applications and financial reports in the portfolio (step 6, same branch): an "Applications" view (original applications as a summary only: no email, phone, birth date, SSN, income or documents; engine admission requests, waiting lists and booking inquiries) and a multi-sector "Reports" page (billed, collected, receivable, overdue, posted operating expenses, occupancy; month/quarter/year/12 months; CSV export). Unknown expenses show as "—", never zero (original residential expenses stay in Accounting). Nothing is copied or deleted. The original Accounting suite and the public listing site are not moved. See `docs/portfolio.md` section 3 quinquies.
- Property creation switch (step 7, same branch, behind `RESIDENTIAL_ENGINE_ENABLED`, off by default): when on, "Add a property" → Residential opens the engine's Residential sector in the owner's organization (the original form stays one link away and is the fallback when the person has no usable organization). Off: nothing changes. **Not done on purpose:** removing the original screens and routes (Accounting, full application records, public site, online payment and lease actions have no engine equivalent yet; the real-data copy has not been run). Removal will go in slices after the real copy is verified and with explicit approval. See `docs/portfolio.md` section 3 sexies.
- Details, assumptions and limits: `docs/sectors.md`. Coverage test: `scripts/e2e-sectors.mjs` (run in CI after the owner journey).

## Verification performed

- Public `/rental-intelligence` route returns 404 after the feature moved into the dashboard.
- Rental Intelligence status defaults to disabled.
- Unauthenticated leasing APIs return access-denied responses.
- Existing local application pages and Rental Intelligence API return successfully in the development server.
