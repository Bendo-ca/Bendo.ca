const path = require("node:path");
require("dotenv").config({
  path: process.env.DOTENV_CONFIG_PATH || path.resolve(process.cwd(), ".env.local"),
});

function parsePort(value, fallback) {
  const port = Number.parseInt(value || "", 10);
  return Number.isFinite(port) ? port : fallback;
}

function createConnectionConfig() {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  return {
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: parsePort(process.env.MYSQL_PORT, 3307),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "propertypro",
    charset: "utf8mb4",
  };
}

module.exports = {
  client: "mysql2",
  connection: createConnectionConfig(),
  pool: {
    min: 0,
    max: 10,
  },
  migrations: {
    directory: "./database/migrations",
    tableName: "knex_migrations",
  },
  seeds: {
    directory: "./database/seeds",
  },
  useNullAsDefault: false,
};
