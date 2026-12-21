/**
 * Copy every MongoDB user into the MySQL authentication tables.
 *
 * Usage: npm run db:sync-users [-- --dry-run]
 *
 * Needed once for databases created before both stores were kept in step, and
 * safe to run again. It never changes an existing password: a credential is
 * copied from MongoDB only when MySQL has none for that user.
 */
import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

import { MongoClient, ObjectId } from "mongodb";

import { closeMySqlPool, getMySqlPool } from "@/lib/mysql";
import { mirrorUserToSql } from "@/lib/user-sync";

const DRY_RUN = process.argv.includes("--dry-run");
const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");

  const client = new MongoClient(uri);
  const summary = {
    scanned: 0,
    synced: 0,
    passwordsCopied: 0,
    profilesRestored: 0,
    failed: 0,
  };

  try {
    await client.connect();
    const db = client.db();
    const legacyAccounts = db.collection("auth_accounts");

    for await (const user of db.collection("users").find({})) {
      summary.scanned++;
      if (DRY_RUN) continue;
      const id = String(user._id);
      try {
        await mirrorUserToSql(user);
        summary.synced++;

        const [existing] = await getMySqlPool().query<any[]>(
          "SELECT id FROM accounts WHERE providerId = 'credential' AND userId = ?",
          [id],
        );
        if (existing.length) continue;

        const legacy = await legacyAccounts.findOne({
          providerId: "credential",
          userId: { $in: [user._id, id] as any[] },
        });
        const hash = legacy?.password ?? user.password;
        if (typeof hash !== "string" || !BCRYPT_HASH.test(hash)) continue;

        await getMySqlPool().query(
          `INSERT INTO accounts (id, userId, accountId, providerId, password, createdAt, updatedAt)
           VALUES (?, ?, ?, 'credential', ?, NOW(3), NOW(3))`,
          [id, id, id, hash],
        );
        summary.passwordsCopied++;
      } catch (error) {
        summary.failed++;
        console.error(`User ${id} could not be synced:`, (error as Error).message);
      }
    }

    // The other direction: accounts that only exist in MySQL (for example the
    // first administrator created by older versions) get their profile back.
    const [rows] = await getMySqlPool().query<any[]>(
      "SELECT * FROM users WHERE deletedAt IS NULL",
    );
    const users = db.collection("users");
    for (const row of rows) {
      if (!ObjectId.isValid(row.id)) continue;
      const _id = new ObjectId(String(row.id));
      const found = await users.findOne({ $or: [{ _id }, { email: row.email }] });
      if (found) continue;
      summary.profilesRestored++;
      if (DRY_RUN) continue;
      const createdAt = row.createdAt ?? new Date();
      await users.insertOne({
        _id,
        email: row.email,
        firstName: row.firstName || String(row.name || row.email).split(" ")[0],
        lastName: row.lastName || String(row.name || "").split(" ").slice(1).join(" ") || "-",
        name: row.name,
        phone: row.phone ?? undefined,
        role: String(row.role || "tenant").toLowerCase(),
        isActive: Boolean(row.isActive),
        emailVerified: row.emailVerified || row.emailVerifiedFlag ? createdAt : null,
        emailVerifiedFlag: Boolean(row.emailVerified || row.emailVerifiedFlag),
        deletedAt: null,
        createdAt,
        updatedAt: new Date(),
      });
    }

    console.log(`${DRY_RUN ? "Dry run" : "Sync complete"}:`, summary);
    if (summary.failed) process.exitCode = 1;
  } finally {
    await client.close();
    await closeMySqlPool();
  }
}

main().catch((error) => {
  console.error("Sync failed:", error.message);
  process.exitCode = 1;
});
