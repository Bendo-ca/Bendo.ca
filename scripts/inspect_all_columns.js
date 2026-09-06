const mysql = require('mysql2/promise');

async function inspectColumns() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: '',
    database: 'bendo_db'
  });

  const [usersCols] = await connection.execute("DESCRIBE users");
  console.log("MySQL `users` columns:", usersCols.map(c => c.Field));

  const [rateLimitCols] = await connection.execute("DESCRIBE auth_rate_limits");
  console.log("MySQL `auth_rate_limits` columns:", rateLimitCols.map(c => c.Field));

  await connection.end();
}

inspectColumns();
