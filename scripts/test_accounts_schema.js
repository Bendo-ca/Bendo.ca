const mysql = require('mysql2/promise');

async function checkAccounts() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: '',
    database: 'bendo_db'
  });

  const [colsAccounts] = await connection.execute("DESCRIBE accounts");
  console.log("`accounts` table columns:", colsAccounts.map(c => c.Field));

  await connection.end();
}

checkAccounts();
