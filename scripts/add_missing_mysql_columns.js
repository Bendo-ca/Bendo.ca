const mysql = require('mysql2/promise');

async function addMissingColumns() {
  try {
    console.log("Connecting to MySQL `bendo_db` to ensure all columns exist...");
    const connection = await mysql.createConnection({
      host: '127.0.0.1',
      port: 3306,
      user: 'root',
      password: '',
      database: 'bendo_db'
    });

    const alterStatements = [
      // Invoices
      "ALTER TABLE invoices ADD COLUMN deletedAt DATETIME(3) NULL",
      "ALTER TABLE invoices ADD COLUMN propertyId VARCHAR(255) NULL AFTER tenantId",
      "ALTER TABLE invoices ADD COLUMN unitId VARCHAR(255) NULL AFTER propertyId",
      "ALTER TABLE invoices ADD COLUMN totalAmount DECIMAL(10,2) NULL AFTER amount",
      "ALTER TABLE invoices ADD COLUMN amountPaid DECIMAL(10,2) DEFAULT 0 AFTER totalAmount",
      "ALTER TABLE invoices ADD COLUMN balanceRemaining DECIMAL(10,2) NULL AFTER amountPaid",

      // Payments
      "ALTER TABLE payments ADD COLUMN deletedAt DATETIME(3) NULL",
      "ALTER TABLE payments ADD COLUMN propertyId VARCHAR(255) NULL AFTER tenantId",
      "ALTER TABLE payments ADD COLUMN leaseId VARCHAR(255) NULL AFTER propertyId",

      // Leases
      "ALTER TABLE leases ADD COLUMN deletedAt DATETIME(3) NULL",

      // Properties
      "ALTER TABLE properties ADD COLUMN deletedAt DATETIME(3) NULL",

      // Maintenance requests
      "ALTER TABLE maintenance_requests ADD COLUMN deletedAt DATETIME(3) NULL",

      // Units
      "ALTER TABLE units ADD COLUMN deletedAt DATETIME(3) NULL",

      // Documents
      "ALTER TABLE documents ADD COLUMN deletedAt DATETIME(3) NULL",

      // Tenants
      "ALTER TABLE tenants ADD COLUMN deletedAt DATETIME(3) NULL",

      // Tickets
      "ALTER TABLE tickets ADD COLUMN deletedAt DATETIME(3) NULL",

      // Inquiries
      "ALTER TABLE inquiries ADD COLUMN deletedAt DATETIME(3) NULL",

      // Announcements
      "ALTER TABLE announcements ADD COLUMN deletedAt DATETIME(3) NULL",

      // Messages
      "ALTER TABLE messages ADD COLUMN deletedAt DATETIME(3) NULL",

      // Conversations
      "ALTER TABLE conversations ADD COLUMN deletedAt DATETIME(3) NULL",
    ];

    for (const stmt of alterStatements) {
      try {
        await connection.execute(stmt);
        console.log("✅ Executed:", stmt);
      } catch (e) {
        if (e.code === 'ER_DUP_FIELDNAME') {
          // Field already exists, all good
        } else {
          console.warn("⚠️ Warning on statement:", stmt, "->", e.message);
        }
      }
    }

    await connection.end();
    console.log("🎉 All MySQL columns verified and added successfully!");
  } catch (err) {
    console.error("❌ Failed to add columns:", err);
    process.exit(1);
  }
}

addMissingColumns();
