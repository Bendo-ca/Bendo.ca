/**
 * Keeps the MySQL `users` row (used by Better Auth to sign people in) in step
 * with the MongoDB user profile (used by the rest of the application).
 *
 * The application writes users from many places (admin screens, rental
 * applications, invitations, seeds). Doing the copy in model middleware means a
 * new call site cannot forget it.
 *
 * On update only the fields that changed are copied, so values that live only in
 * MySQL (failed login attempts, lock expiry, last login) are never overwritten.
 *
 * Limitation: the two databases cannot share a transaction. If a MongoDB
 * transaction aborts after a save, the MySQL row can be left behind; running
 * `npm run db:sync-users` reconciles profiles afterwards.
 */
import type { Query, Schema } from "mongoose";
import type { RowDataPacket } from "mysql2/promise";

type RawUser = Record<string, any>;

/** MongoDB field -> MySQL columns it feeds. */
const FIELD_COLUMNS: Record<string, string[]> = {
  email: ["email"],
  name: ["name"],
  firstName: ["firstName", "name"],
  lastName: ["lastName", "name"],
  role: ["role", "tenantStatus"],
  isActive: ["isActive"],
  isLocked: ["isLocked"],
  tenantStatus: ["tenantStatus"],
  approvalStatus: ["approvalStatus"],
  deletedAt: ["deletedAt"],
  phone: ["phone"],
  avatar: ["avatar"],
  emailVerified: ["emailVerified", "emailVerifiedFlag"],
  emailVerifiedFlag: ["emailVerified", "emailVerifiedFlag"],
};

export function toSqlUserColumns(user: RawUser): Record<string, unknown> {
  const composed = [user.firstName, user.lastName].filter(Boolean).join(" ");
  const verified = Boolean(user.emailVerified || user.emailVerifiedFlag);
  return {
    email: String(user.email || "").toLowerCase(),
    name: user.name || composed || String(user.email || ""),
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    role: user.role ?? "tenant",
    isActive: user.isActive === false ? 0 : 1,
    isLocked: user.isLocked ? 1 : 0,
    tenantStatus:
      (user.role ?? "tenant") === "tenant" ? (user.tenantStatus ?? null) : null,
    approvalStatus: user.approvalStatus ?? null,
    deletedAt: user.deletedAt ?? null,
    phone: user.phone ?? null,
    avatar: user.avatar ?? null,
    emailVerified: verified ? 1 : 0,
    emailVerifiedFlag: verified ? 1 : 0,
  };
}

async function pool() {
  const { getMySqlPool } = await import("./mysql");
  return getMySqlPool();
}

/**
 * @param changed Mongo fields that changed, or `null` to copy every field.
 */
export async function mirrorUserToSql(
  user: RawUser,
  changed: string[] | null = null,
): Promise<void> {
  const id = String(user._id);
  const values = toSqlUserColumns(user);
  const db = await pool();

  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id FROM users WHERE id = ? LIMIT 1",
    [id],
  );

  if (values.email && (rows.length === 0 || changed?.includes("email"))) {
    // A deleted account must not keep its address reserved for sign-in.
    await db.query(
      `UPDATE users SET email = CONCAT('deleted.', id, '.', email)
       WHERE email = ? AND id <> ? AND deletedAt IS NOT NULL`,
      [values.email, id],
    );
  }

  if (rows.length === 0) {
    if (!values.email) return;
    const columns = ["id", ...Object.keys(values), "createdAt", "updatedAt"];
    await db.query(
      `INSERT INTO users (${columns.map((c) => `\`${c}\``).join(", ")})
       VALUES (${columns.map(() => "?").join(", ")})`,
      [id, ...Object.values(values), user.createdAt ?? new Date(), new Date()],
    );
    return;
  }

  const columns =
    changed === null
      ? Object.keys(values)
      : [
          ...new Set(
            changed.flatMap((field) => FIELD_COLUMNS[field.split(".")[0]] ?? []),
          ),
        ];
  if (columns.length === 0) return;

  await db.query(
    `UPDATE users SET ${columns.map((c) => `\`${c}\` = ?`).join(", ")}, updatedAt = ?
     WHERE id = ?`,
    [...columns.map((c) => values[c]), new Date(), id],
  );
}

export async function removeSqlUser(userId: unknown): Promise<void> {
  const id = String(userId);
  const db = await pool();
  await db.query("DELETE FROM sessions WHERE userId = ?", [id]);
  await db.query("DELETE FROM accounts WHERE userId = ?", [id]);
  await db.query("DELETE FROM users WHERE id = ?", [id]);
}

/** Demo reset only. */
export async function removeAllSqlUsers(): Promise<void> {
  const db = await pool();
  await db.query("DELETE FROM sessions");
  await db.query("DELETE FROM accounts");
  await db.query("DELETE FROM users");
}

function updatedFields(update: Record<string, any>): string[] {
  const fields: string[] = [];
  for (const [key, value] of Object.entries(update)) {
    if (!key.startsWith("$")) fields.push(key);
    else if (value && typeof value === "object") fields.push(...Object.keys(value));
  }
  return fields;
}

async function matchingIds(query: any, limitToOne: boolean) {
  const conditions = query.cast(query.model, { ...query.getFilter() });
  const cursor = query.model.collection.find(conditions, {
    projection: { _id: 1 },
    session: query.getOptions().session,
  });
  if (query.getOptions().sort) cursor.sort(query.getOptions().sort);
  if (limitToOne) cursor.limit(1);
  return (await cursor.toArray()).map((doc: RawUser) => doc._id);
}

export function attachSqlUserMirror(schema: Schema<any, any, any>): void {
  const s = schema as any;

  s.pre("save", function (this: any) {
    this.$locals.sqlMirror = {
      isNew: this.isNew,
      changed: this.modifiedPaths(),
    };
  });

  s.post("save", async function (doc: any) {
    const info = doc.$locals?.sqlMirror;
    await mirrorUserToSql(
      doc.toObject({ depopulate: true, virtuals: false, getters: false }),
      info?.isNew === false ? info.changed : null,
    );
  });

  s.post("insertMany", async function (docs: any[]) {
    for (const doc of docs) {
      await mirrorUserToSql(doc.toObject ? doc.toObject() : doc);
    }
  });

  for (const op of ["findOneAndUpdate", "updateOne", "updateMany"]) {
    s.pre(op, async function (this: any) {
      this._sqlMirrorIds = await matchingIds(this, op !== "updateMany");
    });

    s.post(op, async function (this: Query<unknown, unknown> & any) {
      const update = (this.getUpdate() ?? {}) as Record<string, any>;
      let ids = this._sqlMirrorIds ?? [];
      // An upsert that created the document matched nothing beforehand.
      if (ids.length === 0 && this.getOptions().upsert) {
        ids = await matchingIds(this, true);
      }
      const changed = updatedFields(update);
      for (const _id of ids) {
        const raw = await this.model.collection.findOne(
          { _id },
          { session: this.getOptions().session },
        );
        if (raw) await mirrorUserToSql(raw, changed);
      }
    });
  }

  for (const op of ["findOneAndDelete", "deleteOne", "deleteMany"]) {
    s.pre(op, { document: false, query: true }, async function (this: any) {
      this._sqlMirrorIds = await matchingIds(this, op !== "deleteMany");
    });
    s.post(op, { document: false, query: true }, async function (this: any) {
      for (const id of this._sqlMirrorIds ?? []) await removeSqlUser(id);
    });
  }
}
