# Upgrading PropertyPro

## v2.3 → v3.0

v3.0 replaces the authentication library (NextAuth/Auth.js → Better Auth) and
requires a one-time database migration.

**What this means for you:**

| | |
|---|---|
| Passwords | **Unchanged.** Nobody has to reset anything. |
| Signed-in users | Signed out once. They log back in with the same password. |
| User, property, lease, payment, tenant data | Untouched. |
| Downtime | Only while you copy files and run the migration. |

> **Why the library changed:** Auth.js entered security-patch-only maintenance in
> September 2025 and its v5 line never left beta. Better Auth is the successor
> maintained by the same team, and it fixes several problems that could not be
> fixed on the old stack — most importantly that "terminate session" did not
> actually terminate a session, and that a password reset left an attacker's
> existing session working.

---

## Before you start

**1. Take a backup.** Settings → Backups → *Create backup*, or `mongodump`.
Do not skip this. It is the whole rollback plan.

**2. Note your current secret.** Open your `.env.local` and find
`NEXTAUTH_SECRET`. You are going to keep this value.

**3. Check whether you have customised any files.** See
[Customised installations](#customised-installations) below — this is the one
step that catches people out.

---

## Upgrade

### 1. Replace the application files

Copy the v3.0 files over your installation, preserving `.env.local` and any
local upload directory (`./uploads` by default).

### 2. Install dependencies

```bash
pnpm install
```

### 3. Environment

No change is required. v3.0 reads `BETTER_AUTH_SECRET` first and falls back to
`AUTH_SECRET`, then `NEXTAUTH_SECRET`, so your existing configuration keeps
working.

If you would rather use the new names, copy the **same value** across — do not
generate a new secret unless you intend to sign everyone out:

```bash
BETTER_AUTH_SECRET=<your existing NEXTAUTH_SECRET value>
BETTER_AUTH_URL=<your existing NEXTAUTH_URL value>
```

### 4. Run the migration

Preview first — this writes nothing:

```bash
pnpm db:migrate-better-auth --dry-run
```

Then run it:

```bash
pnpm db:migrate-better-auth
```

Expected output:

```
Migration complete

  users scanned .............. 128
  credential accounts created  126
  already migrated ........... 0
  users without a password ... 2
  emailVerifiedFlag set ...... 128
  names backfilled ........... 128
  stale sessions removed ..... 340
  schema version ............. v1
```

`users without a password` counts OAuth-only accounts and invitations that were
never accepted. They sign in through their provider or their invitation link and
need no credential record, so a non-zero number here is normal.

The script is **safe to re-run**. It skips anything already migrated, so if it
is interrupted, just run it again.

### 5. Build and restart

```bash
pnpm build
pnpm start
```

### 6. Verify

- Sign in with an existing account and its **existing password**
- Settings → Security → active sessions lists your session
- Terminating a session signs that device out on its next request

---

## If something goes wrong

### Every API call returns 503 "database schema v0 but the application requires v1"

The migration has not run, or did not finish. Run step 4. This message is the
intended behaviour — v3.0 refuses to serve requests against an un-migrated
database rather than answering correct passwords with "invalid credentials".

### Sign-in says "Invalid email or password" for a password you know is right

Same cause. Run step 4.

### The build fails on `next-auth/react`

A file you customised still imports the old client. See
[Customised installations](#customised-installations).

---

## Customised installations

v3.0 changed **74 files** in a mechanical way. If you edited any of them, your
version will be preserved when you copy files over — and will then be out of
step with the rest of the app.

**The import path moved:**

```diff
- import { useSession, signIn, signOut } from "next-auth/react";
+ import { useSession, signIn, signOut } from "@/lib/auth-client";
```

`useSession()`, `signIn()` and `signOut()` keep the same signatures and return
shapes, so this is the only change most files need.

**Files most likely to matter:**

| File | Change |
|---|---|
| `src/lib/auth.ts` | Rewritten. If you customised it, re-apply your changes on top of the new version. |
| `src/app/auth/signin/sign-in-client.tsx` | Error handling changed |
| Any dashboard page or component using `useSession` | Import path only |

The old `next-auth` package is still installed in v3.0 specifically so a
customised file that still imports it does not break your build. It is scheduled
for removal in v3.1 — please migrate your customisations before then.

---

## Rolling back

Rollback is possible because the migration is **additive**: it copies password
hashes rather than moving them, and leaves the originals in place.

| Situation | Rollback |
|---|---|
| No one has changed their password since upgrading | Restore the v2.3 files. Everything works. |
| Someone has changed their password | Their original hash was cleared. Restore your **backup**, or have those users reset their passwords. |

To roll back:

1. Restore the v2.3 application files
2. `pnpm install`
3. Users sign in again with their existing passwords

The `auth_accounts`, `app_schema` and Better Auth session records left behind are
inert under v2.3 and can be dropped, or left in place if you intend to upgrade
again.

---

## Questions

Include the output of `pnpm db:migrate-better-auth --dry-run` when contacting
support — it identifies the state of your database immediately.
