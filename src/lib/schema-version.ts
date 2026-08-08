import type { Db } from "mongodb";

// Deliberately NOT marked "server-only": the migration script imports
// setSchemaVersion from here and runs under tsx, outside Next.js, where that
// module does not resolve. Nothing in this file touches a secret — it reads and
// writes a single integer — so the constraint costs nothing.

/**
 * Database schema version gate.
 *
 * PropertyPro ships as source that customers deploy themselves, so a new
 * release arrives as replaced files against a database that has not moved. When
 * a release needs a data migration, the failure mode without this check is
 * miserable and misleading: v4.0 moved every password onto a Better Auth
 * `account` record, so an un-migrated deployment answers every correct password
 * with "Invalid email or password". The operator concludes the upgrade broke
 * their login rather than that they have a migration left to run.
 *
 * Blocking API requests with an instruction is the whole point. It mirrors the
 * database-restore lock in `./backups/operation-lock` — same 503, same shape —
 * because operators have already met that message during a restore.
 */

/**
 * Bump this whenever a release needs a migration, and have that migration call
 * `setSchemaVersion` on success.
 *
 * It is a plain counter, deliberately not tied to the application version:
 * most releases need no migration, so coupling the two would force a bump on
 * every release and make "which schema does this database have" ambiguous. A
 * database that predates this mechanism reads as 0.
 */
export const REQUIRED_SCHEMA_VERSION = 1;

const SCHEMA_CONTROL_COLLECTION = "app_schema";
const STATE_CACHE_MS = 10_000;

export interface SchemaVersionState {
  satisfied: boolean;
  current: number;
  required: number;
}

let cachedState: { value: SchemaVersionState; checkedAt: number } | null = null;

/**
 * Read the recorded schema version.
 *
 * Cached briefly: this runs ahead of every authenticated API handler, and the
 * value only changes when a migration script writes it.
 */
export async function getSchemaVersionState(
  db: Db | undefined
): Promise<SchemaVersionState> {
  if (!db) {
    // Nothing to check against yet — never block on an absent connection.
    return { satisfied: true, current: REQUIRED_SCHEMA_VERSION, required: REQUIRED_SCHEMA_VERSION };
  }

  const now = Date.now();
  if (cachedState && now - cachedState.checkedAt < STATE_CACHE_MS) {
    return cachedState.value;
  }

  const doc = await db
    .collection<{ _id: string; version: number }>(SCHEMA_CONTROL_COLLECTION)
    .findOne({ _id: "global" }, { projection: { version: 1 } });

  const current = typeof doc?.version === "number" ? doc.version : 0;
  const value: SchemaVersionState = {
    satisfied: current >= REQUIRED_SCHEMA_VERSION,
    current,
    required: REQUIRED_SCHEMA_VERSION,
  };

  cachedState = { value, checkedAt: now };
  return value;
}

/** Record the schema version. Called by the migration scripts on success. */
export async function setSchemaVersion(
  db: Db,
  version: number = REQUIRED_SCHEMA_VERSION
): Promise<void> {
  await db
    .collection<{ _id: string; version: number; updatedAt: Date }>(
      SCHEMA_CONTROL_COLLECTION
    )
    .updateOne(
      { _id: "global" },
      { $set: { version, updatedAt: new Date() } },
      { upsert: true }
    );
  cachedState = null;
}


export function schemaUpgradeMessage(state: SchemaVersionState): string {
  return (
    `This deployment is running database schema v${state.current} but the ` +
    `application requires v${state.required}. Run "pnpm db:migrate-better-auth" ` +
    `to finish the upgrade — see UPGRADE.md. No data is lost in the meantime.`
  );
}
