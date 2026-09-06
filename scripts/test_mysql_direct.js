const mysql = require('mysql2/promise');

async function testDirectConnection() {
  const url = process.env.DATABASE_URL || "mysql://root:@localhost:3306/bendo_db";
  console.log(`Connecting to MySQL with URI: ${url}...`);

  try {
    const connection = await mysql.createConnection(url);
    console.log("Connected directly to MySQL successfully!");
    
    // Create database if not exists
    await connection.query("CREATE DATABASE IF NOT EXISTS bendo_db;");
    await connection.query("USE bendo_db;");

    const [rows] = await connection.query("SHOW TABLES;");
    console.log("Existing tables in bendo_db:", rows);

    await connection.end();
  } catch (error) {
    console.error("Direct Connection Error:", error.message);
  }
}

testDirectConnection();
