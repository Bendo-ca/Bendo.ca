# Shared engineering handoff

Either founder or agent can pick up any task. Use one entry per active task and keep unrelated entries intact. Git history and the current remote branches take precedence over this snapshot. Local changes are only available on the machine that holds them.

## Starting point

- [Implementation status](IMPLEMENTATION_STATUS.md) covers existing workflows. [Sector architecture](sectors.md) describes the shared engine, access rules and limitations.
- [Product strategy](strategy/README.md) records the founders' priorities. The [initial architecture audit](architecture-phase-0-audit.md) is historical context.
- Check current branches with `git fetch origin --prune` and `git branch -avv`. Compare a candidate branch using `git log --oneline origin/master..origin/BRANCH` and `git diff --stat origin/master...origin/BRANCH`. Inspect changes before deciding what to reuse.

## Open work as of 2026-12-30

### Residential migration and unified portfolio

- **State** — PR #3 merged all eight commits at `54a3683`. Master and the portfolio branch share the same baseline. See [portfolio design and rollout](portfolio.md).
- **Evidence** — The merged tree matches `3ae0a24`. Local TypeScript and 492 domain tests passed. [CI attempt 2](https://github.com/Bendo-ca/Bendo.ca/actions/runs/52682034306/attempts/2) passed all four jobs, including 890 end-to-end checks, isolation, dry run, repeat copy, flag-off fallback, backup and restore.
- **Next action** — No production copy or activation occurred. Before any authorized rollout, verify a current backup and reconcile a new dry-run report with source records. Keep legacy screens for accounting, original files and signatures.
- **Risk** — Keep simulated payments separate from live settlement. Do not enable the new engine in production on the strength of algorithm tests alone.

### Platform administration

- **State** — Local changes on top of `54a3683`. [HQ enrollment and recovery](HQ.md) covers the new server-only owner list, plan controls and legacy role mapping. No accounts enrolled.
- **Evidence** — 500 domain tests and TypeScript passed. Isolated authenticated tests covered MFA replay, rate limits, manager denial and both plan APIs. Two audit entries verified in MongoDB.
- **Next action** — Verify recovery accounts, configure owner IDs and TOTP keys together, test revocation in staging and review privileged routes outside shared guards.

### Coherence review, SaaS hardening, quick actions and payment journal

- **State** — 2026-12-31, base `b4d03a6`. `feature/journal-paiements` contains #4 (`feature/revue-coherence`), #6 (`feature/saas-solide`) and #7 (`feature/portefeuille-actions`). The founder authorized merging it into `master` once CI is green. Check the pull request for the merge state. Not deployed. No local-only changes.
- **Changes** — #4: space status follows agreements, demo data command. #6: seed routes closed unless `ALLOW_SEED_ROUTES=true`, add shortcuts, contrast, missing strings. #7: quick actions gated by server-side `canAct`. This branch: append-only `payments` on `SectorCharge` with one new index, `PUT` charge fields `paymentCents`, `paymentDate` and `paymentMethod`, `GET /api/portfolio/payments`, `GET /api/user/permissions` (own effective permissions only), one menu entry to sectors, organization-only header switcher. See [portfolio design](portfolio.md) sections 3 septies to 3 decies.
- **Evidence** — See the pull request for CI. Locally: TypeScript, domain tests (one known sandbox-only failure), sector, residential engine, copy and portal journeys, and browser checks. Simultaneous payments are only verified strictly in CI, on MongoDB.
- **Next action** — Reports by payment date cover engine sectors only. GST/QST needs an accountant's rules first. Not started: AI foundation, legacy screen removal (needs a real-data copy with backup and explicit approval).
- **Risk** — Charges paid before the journal without `paidAt` appear as undated in the payments report. Brand blue `#3b82f6` is 3.7:1 against white text (below AA for small text), left as a brand decision. Legal texts are not lawyer-reviewed.
- **Recovery** — No data migration. Reverting the merge commit is safe: older code ignores the `payments` field and balances stay in `paidCents`. Payments recorded after a revert would not reach the journal, so reconcile before re-applying.

## Handoff template

Copy this block for a new task. Replace stale entries when work is merged and move lasting decisions into the relevant design document.

### Task and intended outcome

- **State** — Date, branch, base, last tested commit, local-only files or patch location, publication and deployment status.
- **Changes** — Files, shared interfaces, schema changes and feature flags affected.
- **Evidence** — Commands run, results, failures and checks still outstanding.
- **Next action** — First unfinished step, acceptance criteria, blockers and independent work that can continue.
- **Recovery** — Safe rollback or recovery steps for migrations and operational changes. Never include secrets or customer data.

### Three-level access update

- Local only. See [HQ rollout](HQ.md) before deploying. Missing enrollment now closes legacy admin sessions. Customer permission overrides cannot elevate a role to admin.
- 505 domain tests, TypeScript and both authenticated HQ suites passed locally. Verified commercial property filtering, grant replacement, revocation, organization isolation and SQL ID login audits. Authenticated property checks passed for all eight sectors, along with legacy property and list checks. Staff case creation and resolution passed for all four duties. Production enrollment remains pending.

### Mandatory acceptance checks

The CI job **Mandatory acceptance** requires successful verification, authenticated workflows and deployment recovery tests. Configure this exact check as required in GitHub branch protection after the workflow has run. A local checkout cannot enforce repository rules.

- Run npm run test:acceptance only on the isolated loopback test stack. Use the CI enrollment helper and environment from .github/workflows/ci.yml. It creates synthetic users and records. It requires a MongoDB replica set, MySQL, HQ_TEST_ONLY=1, BASE_URL, E2E_ADMIN_EMAIL, E2E_ADMIN_KEY and E2E_PASSWORD. Keep all test credentials out of version control.
- scripts/acceptance.mjs verifies organization and tenant boundaries, immediate membership revocation, HQ denial, downgrade retention and membership and plan audit events. src/scripts/acceptance-migration.ts runs the production copy service twice for a new synthetic owner and checks billed, paid and outstanding cents, source references and stable IDs.
- scripts/e2e-copy-residential.mjs separately compares the original and migrated portfolio. deploy/test-backup-restore.sh validates production backup tooling and a unique MongoDB index on an ephemeral CI runner. Never run that destructive restore test against a shared Docker installation.
