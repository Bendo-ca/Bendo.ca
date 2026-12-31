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

### Coherence review, SaaS hardening and portfolio quick actions

Three stacked draft PRs by the same author, none merged, nothing deployed. Each contains the previous one: #4 `feature/revue-coherence` → #6 `feature/saas-solide` → `feature/portefeuille-actions` (PR number in GitHub). Merge in that order or merge the last one alone.

- **State** — 2026-12-31. All pushed to `origin`, not merged, not deployed. #4 head `75957c1`, #6 head `6197b38` (CI 5/5 green on #6), base `origin/master` `b4d03a6`. The quick-actions branch head is the latest commit on `feature/portefeuille-actions`; CI result is in its PR. No local-only changes outside these branches.
- **Changes** — #4: a space status follows its agreements; demo data command `npm run demo:sectors -- --email=<email> --confirm-demo` (local URLs only, idempotent, additive); charge status labels; sector vocabulary in lists. #6: seed routes (`/api/seed/*`) closed unless `ALLOW_SEED_ROUTES=true`; "Add in sector" shortcuts with deep links (`?tab=…&kind=…&new=1`); property preselected when only one exists; contrast fixes (WCAG AA); missing English strings plus a fr/en key-completeness test. Quick actions branch: "Mark paid" on engine charges and "Mark done" on engine work orders directly in the portfolio lists, shown only when the server sets `canAct` for the caller's role. See [portfolio design](portfolio.md) sections 3 septies, octies and nonies.
- **Evidence** — Local (FerretDB sandbox, no replica set): TypeScript clean; 514 of 515 domain tests (one known failure caused by the sandbox database lacking `$cond`/`$facet`, passes in CI); sector journey 328 checks, 0 failed; browser checks for quick actions, roles (viewer, accountant) and accessibility. The mandatory acceptance job only runs in CI.
- **Next action** — Review and merge in order, or ask for changes. Follow-ups, by value: make the portfolio fully editable (add inspection, document, partial payment); one way into a sector instead of three; a payment log (new data model, needed for reports by payment date and TPS/TVQ — tax rules need an accountant). Not started: AI foundation, legacy screen removal (needs a real-data copy with backup and explicit approval).
- **Risk** — `src/hooks/useRolePermissions.ts` still calls `/api/roles?search=…`, which HQ (#5) now restricts to platform owners, so every dashboard load logs a harmless 403 in the console for other roles (falls back to defaults). Not changed because it touches the permission model; decide whether to read the role from the session instead. Brand blue `#3b82f6` is 3.7:1 against white text (below AA for small text); left as a brand decision. Legal texts are not lawyer-reviewed.
- **Recovery** — All changes are additive code and documentation. No data migration. Revert by closing the PRs or reverting the merge commit.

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
