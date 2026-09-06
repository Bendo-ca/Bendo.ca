import mysql, {
  type Pool,
  type PoolConnection,
  type PoolOptions,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";

declare global {
  var _mysqlPool: Pool | undefined;
}

function parsePort(value: string | undefined, fallback: number): number {
  const port = Number.parseInt(value || "", 10);
  return Number.isFinite(port) ? port : fallback;
}

function buildPoolOptions(): PoolOptions {
  if (process.env.DATABASE_URL) {
    return {
      uri: process.env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    };
  }

  return {
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: parsePort(process.env.MYSQL_PORT, 3306),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "bendo_db",
    charset: "utf8mb4",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  };
}

export function getMySqlPool(): Pool {
  if (!global._mysqlPool) {
    global._mysqlPool = mysql.createPool(buildPoolOptions());
  }

  return global._mysqlPool;
}

export async function mysqlQuery<
  T extends RowDataPacket[] | RowDataPacket[][] | ResultSetHeader,
>(sql: string, params: any[] = []) {
  const [rows] = await getMySqlPool().execute<T>(sql, params as any);
  return rows;
}

export async function mysqlExecute(sql: string, params: any[] = []) {
  const [result] = await getMySqlPool().execute(sql, params as any);
  return result;
}

export async function withMySqlTransaction<T>(
  work: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  const connection = await getMySqlPool().getConnection();

  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function closeMySqlPool(): Promise<void> {
  if (!global._mysqlPool) {
    return;
  }

  await global._mysqlPool.end();
  global._mysqlPool = undefined;
}
