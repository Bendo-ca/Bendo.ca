# Verified feature inventory

Status reflects code inspection, not a production-readiness certification. Acceptance tests below describe required coverage; their presence is not implied.

| Module / feature | Industries | Status | Evidence and dependencies | Limitations / improvement | Priority and acceptance |
| --- | --- | --- | --- | --- | --- |
| Properties and embedded units | Residential | Implemented but incomplete | `src/models/Property.ts`, `src/app/api/properties`, property services | Organization scoping and generic spaces are not established | P0: isolation and legacy compatibility tests |
| Organization memberships / workspaces | Foundation | Backend only | `src/models/Organization*.ts`, `src/app/api/workspace`, `src/lib/platform/workspace-server.ts` | Legacy operational records are not scoped by organization; creation is not onboarding | P0: cross-organization and membership-revocation tests |
| Sector / module entitlement | Eight sectors | Implemented for the seven engine sectors | `src/lib/platform/catalog.ts`, `entitlements.ts`, `sector-access-server.ts`, `plans.ts`, `access.ts`; see `docs/sectors.md` | Enforced on every `/api/sectors` route (membership, sector, plan, entitlement, role, property scope). Legacy residential routes do not use it. Hospitality stays "experimental" | Covered by `scripts/e2e-sectors.mjs` and `*-algorithms.test.ts` |
| Onboarding and organization activation | Residential initially | Prototype | `src/lib/platform/onboarding.ts`, registration route | No persisted workflow, verified billing gate, or connected onboarding UI | P0: resume, prerequisites, duplicate creation and authorization tests |
| Authentication and invitations | Shared | Implemented but incomplete | `src/lib/better-auth.ts`, `src/lib/auth.ts`, `src/models/InvitationToken.ts` | Existing flows are not general organization membership invitations; auth currently uses MySQL | P0: invitation expiry, identity binding and existing-user tests |
| Marketplace | Residential | Deprecated | `src/lib/marketplace/policy.ts`, `docs/marketplace.md` | Public access is disabled; private application flow requires implementation and review | P1: public access disabled and internal leasing regression tests |
| Leases, tenants, invoices and maintenance | Residential | Implemented but incomplete | `src/models/Lease.ts`, `Tenant.ts`, `Invoice.ts`, `MaintenanceRequest.ts`; corresponding API routes | Organization scope and workflow integration need review | P1: lifecycle and cross-organization tests |
| Financial performance and payments | Residential | Implemented but incomplete | `src/lib/finance`, `src/lib/services/financial-performance.service.ts`, `src/lib/payments/providers` | Do not assume double-entry ledger or live provider readiness; provider access required | P1: reconciliation, currency, idempotency and provider sandbox tests |
| Documents and messaging | Residential | Implemented but incomplete | `src/models/Document.ts`, `Conversation.ts`, tenant document routes | Organization and relationship access must be audited end to end | P1: unauthorized download and cross-tenant tests |
| Financial model assistant | Finance | Prototype | `src/lib/services/financial-model-assistant.service.ts` | Not a centralized, organization-isolated AI gateway; provider and privacy requirements need review | P2: authorization, prompt-injection and cost-limit tests |
| Commercial operations (leases, CAM reconciliation, valuation) | Commercial | Implemented, tested | `src/lib/sectors/profiles/commercial.ts`, `calc/commercial.ts`, `/dashboard/sectors/commercial` | No legal review of lease clauses; no integrations | Covered by `e2e-sectors.mjs` |
| Condominium operations (fees, special assessments, reserve fund, voting) | Condominiums | Implemented, tested | `profiles/condominiums.ts`, `calc/condominiums.ts` | Quorum and majority thresholds are configurable inputs, not encoded legal rules | Covered by `e2e-sectors.mjs` |
| Self-storage operations (pricing suggestions, delinquency, lien draft) | Self-storage | Implemented, tested | `profiles/self-storage.ts`, `calc/self-storage.ts` | Lien notice is a draft requiring human validation; no gate integration | Covered by `e2e-sectors.mjs` |
| Industrial operations (docks, equipment, compliance records) | Industrial | Implemented, tested | `profiles/industrial.ts`, `calc/industrial.ts` | Records and conflict checks only; no IoT or utility integrations | Covered by `e2e-sectors.mjs` |
| Student housing operations (per-bed leases, move slots, roommate suggestions) | Student housing | Implemented, tested | `profiles/student-housing.ts`, `calc/student.ts` | Semester assumed 4 months; roommate suggestions are advisory | Covered by `e2e-sectors.mjs` |
| Senior living operations (administrative) | Senior living | Implemented, tested (administrative only) | `profiles/senior-living.ts`, `calc/senior.ts` | No clinical or health data by design | Covered by `e2e-sectors.mjs` |
| Hospitality operations (stays, check-in/out, night audit) | Hospitality | Experimental | `profiles/hospitality.ts`, `calc/hospitality.ts` | Accommodation tax rate is configurable (no legal default); no PMS or channel integrations; needs validation by a real operator | Covered by `e2e-sectors.mjs` |
| Single "Add a property" entry by type, one overview card per sector, plan administration screen | Foundation | Implemented, tested | `src/app/dashboard/properties/new`, `src/lib/platform/property-entry.ts`, `plan-admin.ts`, `src/components/sectors/SectorCards.tsx`, `src/app/dashboard/admin/organizations`, `src/app/api/admin/organizations` | Residential data is not migrated into the engine (cards only combine the display); plans still set manually (billing simulated) | Covered by `e2e-sectors.mjs` section 11, `e2e-journey.mjs` section 10 and `property-entry`/`plan-admin`/`residential-summary` unit tests |
| Team members, roles and property scope per organization | Foundation | Implemented, tested | `src/lib/platform/members.ts`, `src/app/api/workspace/route.ts` (`add-member`, `remove-member`) | Members must already be approved Bendo users; no email invitation flow for new users | Covered by `e2e-sectors.mjs` section 9b |

## Dependency order

1. Make workspace creation safe and prohibit activation of unfinished sectors.
2. Design and implement persistent, resumable onboarding with authorized pilot/subscription verification and idempotent organization creation.
3. Introduce tested membership, record, property and entitlement enforcement alongside a reviewed legacy-data assignment plan.
4. Connect invitations and portal routing; preserve existing identity and residential workflows.
5. Stabilize finance and residential operations before adding AI tools or new sectors.

## Current implementation status

- In progress on `feature/workspace-creation-safety`: reject activation of incomplete sectors during workspace creation and serialize membership and entitlement writes before compensating failures.
- Added a draft onboarding model, API and preliminary bilingual screen for organization details, residential selection and portfolio estimates. The flow stops before subscription authorization and does not activate organizations.
- Required before release: integration tests using an isolated MongoDB database, durable onboarding state, atomic/idempotent organization creation, and enforcement of organization scope in operational APIs.
- No migration has been applied. The existing marketplace switch and legacy residential records are unchanged.
