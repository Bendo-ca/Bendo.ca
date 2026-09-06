const mysql = require('mysql2/promise');

async function fullAudit() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: '',
    database: 'bendo_db'
  });

  // Get all tables
  const [tables] = await connection.execute("SHOW TABLES");
  console.log("=== ALL TABLES IN bendo_db ===");
  for (const row of tables) {
    const tableName = Object.values(row)[0];
    console.log(`\n--- TABLE: ${tableName} ---`);
    const [cols] = await connection.execute(`DESCRIBE \`${tableName}\``);
    for (const col of cols) {
      console.log(`  ${col.Field}  (${col.Type})  ${col.Null === 'YES' ? 'NULL' : 'NOT NULL'}  ${col.Key ? 'KEY:'+col.Key : ''}  ${col.Default !== null ? 'DEFAULT:'+col.Default : ''}`);
    }
  }

  // Check row counts
  console.log("\n=== ROW COUNTS ===");
  for (const row of tables) {
    const tableName = Object.values(row)[0];
    const [countRows] = await connection.execute(`SELECT COUNT(*) as c FROM \`${tableName}\``);
    console.log(`  ${tableName}: ${countRows[0].c} rows`);
  }

  await connection.end();
}

fullAudit().catch(e => { console.error(e); process.exit(1); });
