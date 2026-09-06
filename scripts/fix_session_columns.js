const mysql = require('mysql2/promise');

async function addSessionColumns() {
  const c = await mysql.createConnection({
    host: 'localhost', port: 3306, user: 'root', password: '', database: 'bendo_db'
  });

  const alters = [
    ["sessions", "deviceType", "ALTER TABLE sessions ADD COLUMN deviceType VARCHAR(50) DEFAULT 'unknown'"],
    ["sessions", "browser", "ALTER TABLE sessions ADD COLUMN browser VARCHAR(255) NULL"],
    ["sessions", "os", "ALTER TABLE sessions ADD COLUMN os VARCHAR(255) NULL"],
  ];

  for (const [table, col, sql] of alters) {
    try {
      await c.execute(sql);
      console.log(`✅ Added ${col} to ${table}`);
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') console.log(`ℹ️ ${col} already exists`);
      else console.error(`❌ ${e.message}`);
    }
  }

  const [cols] = await c.execute("DESCRIBE sessions");
  console.log("\nFinal sessions columns:", cols.map(c => c.Field).join(', '));

  await c.end();
}

addSessionColumns();
