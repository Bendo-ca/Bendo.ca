# Bendo HQ

The bilingual server-rendered page at `/hq` shows active and suspended organizations, assigned plans and the eight newest organizations. It links to the existing subscription editor. These counts measure organizations, not paid accounts. There is no automatic billing.

## Enrollment

1. Verify that at least one active recovery account has the exact SQL role `admin` before deployment. Review any legacy `property_administrator` and `property administrator` accounts. These now map to property manager access. A role correction requires separate authorization.
2. Independently verify each founder's existing account and immutable authentication ID. Use distinct accounts. Never use an organization ID, email address, role name or publicly supplied identifier as an ownership grant.
3. Generate a separate key per owner in a private terminal without session logging. Both values are secrets. Store the server key in the deployment secret manager and enter the Base32 setup key in the owner's authenticator. Never paste either into Git, tickets or chat.

~~~sh
node -e "const key=require('node:crypto').randomBytes(32).toString('hex'); const otp=require('@better-auth/utils/otp').createOTP(key); console.log('Server key',key); console.log('Authenticator setup key',new URL(otp.url('Bendo HQ','Founder')).searchParams.get('secret'))"
~~~

4. Configure both server variables together. Replace all placeholders. Set BETTER_AUTH_URL to the public HTTPS origin, synchronize clocks and restart every instance.

~~~dotenv
BENDO_HQ_OWNER_IDS=id1,id2
BENDO_HQ_TOTP_KEYS='{"id1":"<server-key-1>","id2":"<server-key-2>"}'
~~~

5. Test each owner separately at /hq/verify and /hq. Confirm managers, unrelated admins and disabled accounts cannot access HQ or change plans.

## Enforcement and recovery

- Without a valid BENDO_HQ_OWNER_IDS list, HQ and legacy administrator sessions are closed. Configure owners and keys before deployment. Review custom routes outside shared guards separately.
- MongoDB hq_mfa tracks five attempts per owner per five minutes. Each 30-second code can succeed once. Verification lasts 30 minutes for one session per owner. Verifying another session replaces the previous proof.
- Empty or malformed owner lists deny access. Missing or duplicate keys block affected owners. Keep an independently verified recovery owner. Remove a revoked ID and its key, restart all instances and revoke that user's sessions. Never unset the list for revocation. For lost devices, independently verify identity and provision a fresh key before restoring access.

## Isolated acceptance test

Use disposable MySQL and MongoDB databases and a local app with a synthetic enrolled admin. Run node scripts/e2e-hq.mjs with BASE_URL=http://localhost:31594, HQ_TEST_ONLY=1, HQ_TEST_EMAIL ending in @e2e.example, HQ_TEST_PASSWORD and HQ_TEST_KEY (raw test server key). The script creates test data, changes plans and exhausts the attempt limit. Use fresh fixtures between runs.

## Three independent access levels

- Platform owners require an active SQL admin account, server enrollment and MFA. Only owners receive legacy administrator sessions and plan controls. Do not issue shared accounts.
- Optional dedicated staff accounts also require an active SQL admin identity, an individual TOTP key and a server-side BENDO_HQ_STAFF_ROLES JSON map keyed by user ID. Keep these accounts out of the owner list. Owner enrollment takes precedence. Staff can open and resolve cases at /hq within their own role. platform_admin sees organization status counts, finance_admin sees active organization counts by plan, support_admin sees recent organization names and statuses, engineering_admin sees database connectivity. Changing duties invalidates the previous MFA proof. Revoke sessions when changing roles.
- New workspace creators receive org_owner. Team editing cannot assign or modify this role. Existing org_admin memberships remain unchanged. Organization administrators, property managers, accountants and employees are governed by the sector permission matrix. Existing maintenance_technician and owner_investor sector memberships need explicit property IDs. Review those records before rollout.
- PUT /api/property-access accepts same-origin JSON with organizationId, propertyId, userId and role. An active organization owner or administrator with unrestricted property scope and the matching sector can set property_owner, tenant, contractor, maintenance_technician or participant. Send null as the role to revoke. GET /api/property-access?organizationId=...&propertyId=... returns the caller's assignment, property name and sector. Property owners also receive a count of spaces excluding offline spaces. Owners and maintenance technicians receive open and in-progress work order counts. Both require an active organization and building. Grants are stored in property_grants by organization, building and account. They do not create staff memberships, authorize financial records or change legacy portal access. Review and revoke grants independently when offboarding.
- The isolated acceptance suite passed for all five internal roles, organization roles, commercial property assignments, cross-organization denial and revocation. No production enrollment or membership migration is automatic. The separate sector and legacy suites cover the workflows below.

### Extended local fixtures

Run the same script a second time with HQ_TEST_STAFF set to the disposable JSON map of TOTP keys. This selects the role suite. In the isolated database, provision one active approved account per staff role plus manager, orgmanager and tenant. Use the role name as the email local part at e2e.example and prefix it with fixture_ for the account ID. Use SQL admin for the four staff accounts, manager for both managers and active tenant status for the tenant. Use the same disposable test password. Configure the staff map and unique MFA keys on the test server. Allow sign-in limits to reset between repeated runs. Never use live accounts.

## Staff operations

Platform administrators track organization reviews, finance tracks billing reviews, support tracks customer cases and engineering tracks incidents. POST /api/hq/cases verifies the origin, live account, assigned duty and current MFA session. Each role shares a queue. MongoDB hq_staff_cases retains the opening and resolution notes, account IDs and timestamps in the same document. The dashboard displays the oldest 50 open cases and the five most recent resolutions. Use reference numbers and avoid sensitive customer information. Resolving a case does not alter plans, charge accounts, change permissions or modify infrastructure.

## Sector and legacy checks

Use only disposable local databases with the fixture accounts above. Set BASE_URL, HQ_TEST_PASSWORD and HQ_TEST_ONLY=1. Run node scripts/e2e-sector-access.mjs with RESIDENTIAL_ENGINE_ENABLED=true on the isolated server. It creates separate workspaces for all eight sectors, tests space edits, restricted membership, property assignment and revocation. Run node scripts/e2e-legacy.mjs with HQ_LEGACY_EMAIL set to a disposable manager address ending in @e2e.example with a 24-character hexadecimal account ID. This checks property edits, unit listing, ownership isolation, and the lease, payment, invoice and maintenance lists. Keep the marketplace disabled and payments simulated. These tests create persistent fixtures.
