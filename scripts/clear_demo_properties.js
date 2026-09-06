const mysql = require('mysql2/promise');

async function clearDemoProperties() {
  try {
    console.log("Connecting to MySQL bendo_db to remove all demo properties...");
    const connection = await mysql.createConnection({
      host: '127.0.0.1',
      port: 3306,
      user: 'root',
      password: '',
      database: 'bendo_db'
    });

    // Disable FK checks temporarily for atomic cleanup or delete in dependency order
    await connection.execute("SET FOREIGN_KEY_CHECKS = 0");

    await connection.execute("DELETE FROM payments");
    console.log("✅ Cleaned payments table");

    await connection.execute("DELETE FROM invoices");
    console.log("✅ Cleaned invoices table");

    await connection.execute("DELETE FROM documents");
    console.log("✅ Cleaned documents table");

    await connection.execute("DELETE FROM maintenance_requests");
    console.log("✅ Cleaned maintenance_requests table");

    await connection.execute("DELETE FROM tickets");
    console.log("✅ Cleaned tickets table");

    await connection.execute("DELETE FROM inquiries");
    console.log("✅ Cleaned inquiries table");

    await connection.execute("DELETE FROM leases");
    console.log("✅ Cleaned leases table");

    await connection.execute("DELETE FROM tenants");
    console.log("✅ Cleaned tenants table");

    await connection.execute("DELETE FROM units");
    console.log("✅ Cleaned units table");

    await connection.execute("DELETE FROM properties");
    console.log("✅ Cleaned properties table");

    await connection.execute("SET FOREIGN_KEY_CHECKS = 1");

    const [propRows] = await connection.execute("SELECT COUNT(*) as count FROM properties");
    console.log("Properties count now:", propRows[0].count);

    await connection.end();
    console.log("🎉 All demo properties and related data have been completely removed!");
  } catch (err) {
    console.error("❌ Cleanup failed:", err);
    process.exit(1);
  }
}

clearDemoProperties();
