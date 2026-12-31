## Shared development and handoffs

Karim, Sif and either founder's coding agent can continue any module within the authorized task. No area requires a particular founder to be available. Coordinate by active task and branch. Keep existing security, review and deployment controls in place.

- Start with `git status -sb`, `git fetch origin --prune` and `git branch -avv`. Read [the shared handoff](docs/DEVELOPMENT_STATUS.md) and inspect overlapping remote work before editing. If offline, flag the last known commit.
- Preserve uncommitted edits. Reuse work already on another branch. If the same files are being edited, isolate your changes on a separate branch or worktree and reconcile them before merging. Never assume an unavailable teammate's work can be discarded.
- Either agent may resume an interrupted task. Check the latest commit and pending changes, run the relevant tests and continue from the first unfinished step. If blocked, record the exact dependency and continue independent authorized work.
- Before handing off substantive work, update the shared handoff with the branch, last tested commit, remaining local changes, test results, risks and next action. Distinguish local, pushed, merged and deployed work. Only publish or deploy when authorized.

## Bendo product strategy

Before planning or changing product features, data models, permissions, pricing, or public claims, read [Bendo product strategy](docs/strategy/README.md). It links both complete founder briefs and explains which assumptions changed.

Core, AI, ESG, and Finance share one platform. ESG can also stand alone. Flex Rent is a proposed flagship within Finance. Keep funded Flex Rent in sandbox until the launch conditions in the strategy are met. Treat projections, partner arrangements, regulatory examples, and roadmap features as proposals unless independently confirmed. The briefs provide context and do not authorize implementation or external actions.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
