/**
 * Brings the MySQL account tables in line with what the application reads and
 * writes today. Additive and safe to run on a new database, on one created by
 * the earlier knex migrations, or on one created from prisma/schema.prisma.
 */

async function addMissingColumns(knex, tableName, definitions) {
  const columns = await knex(tableName).columnInfo();
  const missing = Object.keys(definitions).filter((name) => !columns[name]);
  if (missing.length) {
    await knex.schema.alterTable(tableName, (table) => {
      for (const name of missing) definitions[name](table);
    });
  }
  return missing;
}

const timestamps = (knex, table) => {
  table.datetime("createdAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
  table.datetime("updatedAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
};

/** @param {import("knex").Knex} knex */
exports.up = async function up(knex) {
  const added = await addMissingColumns(knex, "users", {
    emailVerified: (t) => t.boolean("emailVerified").notNullable().defaultTo(false),
    emailVerifiedFlag: (t) => t.boolean("emailVerifiedFlag").notNullable().defaultTo(false),
    phone: (t) => t.string("phone", 32).nullable(),
    avatar: (t) => t.string("avatar", 2048).nullable(),
  });
  if (added.includes("emailVerified")) {
    await knex("users").update({ emailVerified: knex.ref("emailVerifiedFlag") });
  }

  // An ENUM column silently upper-cases roles and rejects custom ones.
  const users = await knex("users").columnInfo();
  if (users.role && users.role.type.toLowerCase() === "enum") {
    await knex.raw("ALTER TABLE users MODIFY role VARCHAR(64) NOT NULL DEFAULT 'tenant'");
  }
  await knex("users").update({ role: knex.raw("LOWER(role)") });

  if (!(await knex.schema.hasTable("sessions"))) {
    await knex.schema.createTable("sessions", (table) => {
      table.string("id", 255).primary();
      table.string("userId", 255).notNullable().index();
      table.string("token", 255).notNullable().unique();
      table.datetime("expiresAt", { precision: 3 }).notNullable().index();
      table.string("ipAddress", 64).nullable();
      table.text("userAgent").nullable();
      timestamps(knex, table);
    });
  }
  await addMissingColumns(knex, "sessions", {
    deviceType: (t) => t.string("deviceType", 64).nullable(),
    browser: (t) => t.string("browser", 128).nullable(),
    os: (t) => t.string("os", 128).nullable(),
  });

  if (!(await knex.schema.hasTable("accounts"))) {
    await knex.schema.createTable("accounts", (table) => {
      table.string("id", 255).primary();
      table.string("userId", 255).notNullable().index();
      table.string("accountId", 255).notNullable();
      table.string("providerId", 255).notNullable();
      table.text("accessToken").nullable();
      table.text("refreshToken").nullable();
      table.datetime("accessTokenExpiresAt", { precision: 3 }).nullable();
      table.datetime("refreshTokenExpiresAt", { precision: 3 }).nullable();
      table.text("scope").nullable();
      table.text("idToken").nullable();
      table.text("password").nullable();
      timestamps(knex, table);
      table.unique(["providerId", "accountId"], "accounts_provider_account_unique");
    });
  }

  if (!(await knex.schema.hasTable("verifications"))) {
    await knex.schema.createTable("verifications", (table) => {
      table.string("id", 255).primary();
      table.string("identifier", 255).notNullable().index();
      table.text("value").notNullable();
      table.datetime("expiresAt", { precision: 3 }).notNullable().index();
      timestamps(knex, table);
    });
  }
};

/**
 * Intentionally a no-op: these tables hold live accounts and sessions, and they
 * may predate this migration.
 */
exports.down = async function down() {};
