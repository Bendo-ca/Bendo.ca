const mysql = require('mysql2/promise');

async function testSchema() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: '',
    database: 'bendo_db'
  });

  const [colsUsers] = await connection.execute("DESCRIBE users");
  console.log("`users` table columns:", colsUsers.map(c => c.Field));

  const [colsProps] = await connection.execute("DESCRIBE properties");
  console.log("`properties` table columns:", colsProps.map(c => c.Field));

  await connection.end();
}

testSchema();
