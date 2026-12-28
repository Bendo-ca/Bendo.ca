# Verified feature inventory

Status reflects code inspection, not a production-readiness certification. Acceptance tests below describe required coverage; their presence is not implied.

| Module / feature | Industries | Status | Evidence and dependencies | Limitations / improvement | Priority and acceptance |
| --- | --- | --- | --- | --- | --- |
| Properties and embedded units | Residential | Implemented but incomplete | `src/models/Property.ts`, `src/app/api/properties`, property services | Organization scoping and generic spaces are not established | P0: isolation and legacy compatibility tests |
| Organization memberships / workspaces | Foundation | Backend only | `src/models/Organization*.ts`, `src/app/api/workspace`, `src/lib/platform/workspace-server.ts` | Legacy operational records are not scoped by organization; creation is not onboarding | P0: cross-organization and membership-revocation tests |
| Sector / module entitlement | Eight sectors planned | Backend only | `src/lib/platform/catalog.ts`, `entitlements.ts`, `entitlement-server.ts` | Helpers are not used by operational routes; incomplete sectors must stay disabled | P0: server-side entitlement bypass tests |
| Onboarding and organization activation | Residential initially | Prototype | `src/lib/platform/onboarding.ts`, registration route | No persisted workflow, verified billing gate, or connected onboarding UI | P0: resume, prerequisites, duplicate creation and authorization tests |
| Authentication and invitations | Shared | Implemented but incomplete | `src/lib/better-auth.ts`, `src/lib/auth.ts`, `src/models/InvitationToken.ts` | Existing flows are not general organization membership invitations; auth currently uses MySQL | P0: invitation expiry, identity binding and existing-user tests |
| Marketplace | Residential | Deprecated | `src/lib/marketplace/policy.ts`, `docs/marketplace.md` | Public access is disabled; private application flow requires implementation and review | P1: public access disabled and internal leasing regression tests |
| Leases, tenants, invoices and maintenance | Residential | Implemented but incomplete | `src/models/Lease.ts`, `Tenant.ts`, `Invoice.ts`, `MaintenanceRequest.ts`; corresponding API routes | Organization scope and workflow integration need review | P1: lifecycle and cross-organization tests |
| Financial performance and payments | Residential | Implemented but incomplete | `src/lib/finance`, `src/lib/services/financial-performance.service.ts`, `src/lib/payments/providers` | Do not assume double-entry ledger or live provider readiness; provider access required | P1: reconciliation, currency, idempotency and provider sandbox tests |
| Documents and messaging | Residential | Implemented but incomplete | `src/models/Document.ts`, `Conversation.ts`, tenant document routes | Organization and relationship access must be audited end to end | P1: unauthorized download and cross-tenant tests |
| Financial model assistant | Finance | Prototype | `src/lib/services/financial-model-assistant.service.ts` | Not a centralized, organization-isolated AI gateway; provider and privacy requirements need review | P2: authorization, prompt-injection and cost-limit tests |
| Commercial, student, senior and other sector operations | Non-residential | Missing | Sector identifiers in `src/lib/platform/catalog.ts` | Catalog entries do not constitute operational products | Later: sector-specific authorization and domain acceptance tests |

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
