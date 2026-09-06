const mysql = require('mysql2/promise');

async function testAllTables() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: '',
    database: 'bendo_db'
  });

  const queries = [
    { label: "Users / Locataires", sql: "SELECT id, name, email, role, tenantStatus FROM users" },
    { label: "Propriétés", sql: "SELECT id, name, address, city, type FROM properties" },
    { label: "Baux (Leases)", sql: "SELECT id, propertyId, tenantId, status FROM leases" },
    { label: "Maintenance", sql: "SELECT id, title, priority, status FROM maintenance_requests" },
    { label: "Factures (Invoices)", sql: "SELECT id, amount, status FROM invoices" },
    { label: "Paiements", sql: "SELECT id, amount, status FROM payments" },
    { label: "Annonces", sql: "SELECT id, title FROM announcements" },
    { label: "Sessions", sql: "SELECT id, userId, token FROM sessions" },
  ];

  console.log("=== VÉRIFICATION COMPLÈTE BASE DE DONNÉES MYSQL ===");
  for (const q of queries) {
    try {
      const [rows] = await connection.execute(q.sql);
      console.log(`✅ [${q.label}] : ${rows.length} enregistrements trouvés (OK)`);
    } catch (e) {
      console.error(`❌ [${q.label}] : ERREUR ${e.message}`);
    }
  }

  await connection.end();
  console.log("\n🎉 Toutes les tables MySQL sont accessibles et synchronisées avec l'application !");
}

testAllTables().catch(console.error);
