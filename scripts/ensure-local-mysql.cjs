// Optional local database startup. Deployment environments leave these two
// MYSQL_LOCAL_* variables unset and continue using their managed database.
const { loadEnvConfig } = require("@next/env");
const { spawn } = require("node:child_process");
const { existsSync } = require("node:fs");
const mysql = require("mysql2/promise");

loadEnvConfig(
  process.cwd(),
  process.env.NODE_ENV !== "production" && process.env.npm_lifecycle_event !== "prestart",
);

async function main() {
  const executable = process.env.MYSQL_LOCAL_EXECUTABLE;
  const config = process.env.MYSQL_LOCAL_CONFIG;
  if (!executable && !config) return;
  if (!executable || !config || !existsSync(executable) || !existsSync(config)) {
    throw new Error("The configured local MySQL executable or config is missing.");
  }

  const options = process.env.DATABASE_URL
    ? { uri: process.env.DATABASE_URL, connectTimeout: 2000 }
    : {
        host: process.env.MYSQL_HOST || "127.0.0.1",
        port: Number(process.env.MYSQL_PORT || 3306),
        user: process.env.MYSQL_USER || "root",
        password: process.env.MYSQL_PASSWORD || "",
        database: process.env.MYSQL_DATABASE || "bendo_db",
        connectTimeout: 2000,
      };

  async function checkConnection() {
    const connection = await mysql.createConnection(options);
    try {
      await connection.query("SELECT 1");
    } finally {
      await connection.end();
    }
  }

  try {
    await checkConnection();
    return;
  } catch (error) {
    // Bad credentials or schema errors must not launch a second server.
    if (error.code !== "ECONNREFUSED") throw error;
  }

  console.log("Starting the configured local MySQL database...");
  const child = spawn(executable, [`--defaults-file=${config}`], {
    detached: true,
    windowsHide: true,
    stdio: "ignore",
  });
  let startupError;
  child.on("error", (error) => { startupError = error; });
  child.unref();

  for (let attempt = 0; attempt < 20; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (startupError) throw startupError;
    try {
      await checkConnection();
      console.log("Local MySQL is ready.");
      return;
    } catch (error) {
      if (error.code !== "ECONNREFUSED") throw error;
    }
  }
  throw new Error("Local MySQL did not start. Check the database error log.");
}

main().catch((error) => {
  // Do not print connection objects or URLs: they may contain credentials.
  console.error(`Local database startup failed: ${error.code || error.message}`);
  process.exitCode = 1;
});
