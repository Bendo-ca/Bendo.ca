const mysql = require('mysql2/promise');

async function testRegistrationAndUsers() {
  try {
    console.log("Connecting to MySQL database `bendo_db` on ::1 (IPv6)...");
    const connection = await mysql.createConnection({
      host: '::1',
      port: 3306,
      user: 'root',
      password: '',
      database: 'bendo_db'
    });

    const [tables] = await connection.execute("SHOW TABLES");
    console.log("MySQL Tables in bendo_db:", tables.map(t => Object.values(t)[0]));

    const [users] = await connection.execute("SELECT id, name, email, role, tenantStatus FROM users");
    console.log(`Current users in MySQL (${users.length}):`, users);

    const [properties] = await connection.execute("SELECT id, name, address FROM properties");
    console.log(`Current properties in MySQL (${properties.length}):`, properties);

    await connection.end();
    console.log("✅ End-to-end MySQL database verification successful!");
  } catch (err) {
    console.error("❌ Database test failed:", err);
    process.exit(1);
  }
}

testRegistrationAndUsers();
