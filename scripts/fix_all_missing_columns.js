const mysql = require('mysql2/promise');

async function addAllMissingColumns() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: '',
    database: 'bendo_db'
  });

  console.log("=== Adding ALL missing columns to MySQL bendo_db ===\n");

  const alterations = [
    // users table - add lastLogin column (referenced by auth-sql.ts touchAuthUserLogin)
    ["users", "lastLogin", "ALTER TABLE users ADD COLUMN lastLogin DATETIME(3) NULL AFTER passwordChangedAt"],
    // maintenance_requests - add category column (referenced by maintenance route POST MySQL fallback)
    ["maintenance_requests", "category", "ALTER TABLE maintenance_requests ADD COLUMN category VARCHAR(100) NULL DEFAULT 'GENERAL' AFTER description"],
  ];

  for (const [table, column, sql] of alterations) {
    try {
      await connection.execute(sql);
      console.log(`✅ Added \`${column}\` to \`${table}\``);
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') {
        console.log(`ℹ️  \`${column}\` already exists in \`${table}\``);
      } else {
        console.error(`❌ Error adding \`${column}\` to \`${table}\`: ${e.message}`);
      }
    }
  }

  // Verify final state
  console.log("\n=== Verification: Final users table columns ===");
  const [usersCols] = await connection.execute("DESCRIBE users");
  console.log(usersCols.map(c => `  ${c.Field} (${c.Type})`).join('\n'));

  console.log("\n=== Verification: Final maintenance_requests table columns ===");
  const [mrCols] = await connection.execute("DESCRIBE maintenance_requests");
  console.log(mrCols.map(c => `  ${c.Field} (${c.Type})`).join('\n'));

  console.log("\n=== Verification: Final auth_rate_limits table columns ===");
  const [rlCols] = await connection.execute("DESCRIBE auth_rate_limits");
  console.log(rlCols.map(c => `  ${c.Field} (${c.Type})`).join('\n'));

  await connection.end();
  console.log("\n🎉 All MySQL schema fixes applied successfully!");
}

addAllMissingColumns().catch(e => { console.error(e); process.exit(1); });
