// Additive bridge from the legacy SQL auth_accounts table to Better Auth's
// current accounts table. Existing credentials and passwords are preserved.
const { loadEnvConfig } = require("@next/env");
const { randomUUID } = require("node:crypto");
const mysql = require("mysql2/promise");

loadEnvConfig(process.cwd());

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const connection = await mysql.createConnection(process.env.DATABASE_URL || {
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "bendo_db",
  });
  const summary = { created: 0, alreadyPresent: 0, skipped: 0, sessionColumnsAdded: 0, dryRun };
  try {
    // The SQL cutover also renamed user_sessions to sessions. The newer table
    // must retain the metadata that Better Auth writes when creating a session.
    const [columns] = await connection.query("SHOW COLUMNS FROM sessions");
    for (const [name, length] of [["deviceType", 64], ["browser", 128], ["os", 128]]) {
      if (!columns.some((column) => column.Field === name)) {
        if (!dryRun) await connection.query(`ALTER TABLE sessions ADD COLUMN \`${name}\` VARCHAR(${length}) NULL`);
        summary.sessionColumnsAdded++;
      }
    }
    const [tables] = await connection.query("SHOW TABLES LIKE 'auth_accounts'");
    if (!tables.length) {
      console.log(JSON.stringify(summary));
      return;
    }
    await connection.beginTransaction();
    const [legacy] = await connection.query(
      "SELECT userId, accountId, password FROM auth_accounts WHERE providerId = 'credential'",
    );
    for (const account of legacy) {
      if (account.accountId !== account.userId || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(account.password || "")) {
        summary.skipped++;
        continue;
      }
      // Serialize migration runs for this identity, without matching across
      // legacy/current columns that may have different SQL collations.
      const [users] = await connection.execute(
        "SELECT id FROM users WHERE id = ? FOR UPDATE", [account.userId],
      );
      if (!users.length) { summary.skipped++; continue; }
      const [existing] = await connection.execute(
        "SELECT id FROM accounts WHERE providerId = 'credential' AND (userId = ? OR accountId = ?)",
        [account.userId, account.accountId],
      );
      if (existing.length) { summary.alreadyPresent++; continue; }
      if (!dryRun) {
        await connection.execute(
          "INSERT INTO accounts (id, userId, accountId, providerId, password, createdAt, updatedAt) VALUES (?, ?, ?, 'credential', ?, NOW(), NOW())",
          [randomUUID(), account.userId, account.accountId, account.password],
        );
      }
      summary.created++;
    }
    if (dryRun) await connection.rollback();
    else await connection.commit();
    console.log(JSON.stringify(summary));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(`Credential migration failed: ${error.code || "unexpected database error"}`);
  process.exitCode = 1;
});
