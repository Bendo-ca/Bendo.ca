const mysql = require('mysql2/promise');

async function wipeAllData() {
  try {
    console.log("Connecting to MySQL bendo_db to wipe all accounts and data...");
    const connection = await mysql.createConnection({
      host: '127.0.0.1',
      port: 3306,
      user: 'root',
      password: '',
      database: 'bendo_db'
    });

    await connection.execute("SET FOREIGN_KEY_CHECKS = 0");

    const tables = [
      'sessions',
      'accounts',
      'auth_rate_limits',
      'audit_logs',
      'notifications',
      'user_settings',
      'verifications',
      'payments',
      'invoices',
      'documents',
      'maintenance_requests',
      'tickets',
      'inquiries',
      'leases',
      'tenants',
      'units',
      'properties',
      'announcements',
      'messages',
      'conversations',
      'users'
    ];

    for (const table of tables) {
      await connection.execute(`DELETE FROM \`${table}\``);
      console.log(`✅ Cleared ${table}`);
    }

    await connection.execute("SET FOREIGN_KEY_CHECKS = 1");

    // Verify
    const [userRows] = await connection.execute("SELECT COUNT(*) as c FROM users");
    const [propRows] = await connection.execute("SELECT COUNT(*) as c FROM properties");
    console.log(`Users remaining: ${userRows[0].c}, Properties remaining: ${propRows[0].c}`);

    await connection.end();
    console.log("🎉 Complete database wipe successful! Ready for fresh start from 0.");
  } catch (err) {
    console.error("❌ Wipe failed:", err);
    process.exit(1);
  }
}

wipeAllData();
