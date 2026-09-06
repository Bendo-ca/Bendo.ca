const mysql = require('mysql2/promise');

async function fixColumns() {
  try {
    console.log("Connecting to MySQL `bendo_db` to sync schema columns...");
    const connection = await mysql.createConnection({
      host: 'localhost',
      port: 3306,
      user: 'root',
      password: '',
      database: 'bendo_db'
    });

    // 1. Add `passwordChangedAt` to `users` if missing
    try {
      await connection.execute("ALTER TABLE users ADD COLUMN passwordChangedAt DATETIME(3) NULL AFTER deletedAt");
      console.log("✅ Added `passwordChangedAt` column to `users` table.");
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') {
        console.log("ℹ️ Column `passwordChangedAt` already exists in `users` table.");
      } else {
        console.error("Error adding passwordChangedAt to users:", e.message);
      }
    }

    // 2. Add `id` and `count` to `auth_rate_limits` if missing
    try {
      await connection.execute("ALTER TABLE auth_rate_limits ADD COLUMN id VARCHAR(255) NULL");
      console.log("✅ Added `id` column to `auth_rate_limits` table.");
    } catch (e) {
      if (e.code !== 'ER_DUP_FIELDNAME') console.error("Error adding id to auth_rate_limits:", e.message);
    }

    try {
      await connection.execute("ALTER TABLE auth_rate_limits ADD COLUMN count INT NOT NULL DEFAULT 1");
      console.log("✅ Added `count` column to `auth_rate_limits` table.");
    } catch (e) {
      if (e.code !== 'ER_DUP_FIELDNAME') console.error("Error adding count to auth_rate_limits:", e.message);
    }

    await connection.end();
    console.log("🎉 MySQL schema migration completed successfully!");
  } catch (err) {
    console.error("❌ Schema fix failed:", err);
    process.exit(1);
  }
}

fixColumns();
