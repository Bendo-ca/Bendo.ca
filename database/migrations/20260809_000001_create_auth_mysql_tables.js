/** @param {import("knex").Knex} knex */
exports.up = async function up(knex) {
  if (!(await knex.schema.hasTable("users"))) {
    await knex.schema.createTable("users", (table) => {
      table.string("id", 255).primary();
      table.string("name", 255).notNullable();
      table.string("email", 255).notNullable().unique();
      table.boolean("emailVerifiedFlag").notNullable().defaultTo(false);
      table.string("avatar", 2048).nullable();
      table.string("role", 64).notNullable().defaultTo("tenant");
      table.boolean("isActive").notNullable().defaultTo(true);
      table.boolean("isLocked").notNullable().defaultTo(false);
      table.string("tenantStatus", 64).nullable();
      table.datetime("deletedAt", { precision: 3 }).nullable();
      table.datetime("passwordChangedAt", { precision: 3 }).nullable();
      table.datetime("lastLogin", { precision: 3 }).nullable();
      table.integer("failedLoginAttempts").notNullable().defaultTo(0);
      table.datetime("lockedUntil", { precision: 3 }).nullable();
      table.string("firstName", 100).nullable();
      table.string("lastName", 100).nullable();
      table.string("phone", 32).nullable();
      table.text("bio").nullable();
      table.string("location", 255).nullable();
      table.string("city", 100).nullable();
      table.string("website", 255).nullable();
      table.string("address", 255).nullable();
      table.datetime("createdAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
      table.datetime("updatedAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
    });
  } else {
    const columns = await knex("users").columnInfo();

    await knex.schema.alterTable("users", (table) => {
      if (!columns.emailVerifiedFlag) table.boolean("emailVerifiedFlag").notNullable().defaultTo(false);
      if (!columns.avatar) table.string("avatar", 2048).nullable();
      if (!columns.isActive) table.boolean("isActive").notNullable().defaultTo(true);
      if (!columns.isLocked) table.boolean("isLocked").notNullable().defaultTo(false);
      if (!columns.tenantStatus) table.string("tenantStatus", 64).nullable();
      if (!columns.deletedAt) table.datetime("deletedAt", { precision: 3 }).nullable();
      if (!columns.passwordChangedAt) table.datetime("passwordChangedAt", { precision: 3 }).nullable();
      if (!columns.lastLogin) table.datetime("lastLogin", { precision: 3 }).nullable();
      if (!columns.failedLoginAttempts) table.integer("failedLoginAttempts").notNullable().defaultTo(0);
      if (!columns.lockedUntil) table.datetime("lockedUntil", { precision: 3 }).nullable();
      if (!columns.firstName) table.string("firstName", 100).nullable();
      if (!columns.lastName) table.string("lastName", 100).nullable();
      if (!columns.bio) table.text("bio").nullable();
      if (!columns.location) table.string("location", 255).nullable();
      if (!columns.city) table.string("city", 100).nullable();
      if (!columns.website) table.string("website", 255).nullable();
      if (!columns.address) table.string("address", 255).nullable();

      // Older installs used an enum with uppercase role names. A string keeps
      // those rows usable while allowing current and custom role names.
      table.string("role", 64).notNullable().defaultTo("tenant").alter();
    });

    if (columns.emailVerified) {
      await knex("users").update({ emailVerifiedFlag: knex.ref("emailVerified") });
    }
    if (columns.image) {
      await knex("users").whereNull("avatar").update({ avatar: knex.ref("image") });
    }
    await knex("users").update({ role: knex.raw("LOWER(role)") });
  }

  await knex.schema.createTable("user_sessions", (table) => {
    table.string("id", 255).primary();
    table.string("userId", 255).notNullable().index();
    table.string("sessionToken", 255).notNullable().unique();
    table.datetime("expiresAt", { precision: 3 }).notNullable().index();
    table.string("ipAddress", 64).nullable();
    table.text("userAgent").nullable();
    table.string("deviceType", 64).nullable();
    table.string("browser", 128).nullable();
    table.string("os", 128).nullable();
    table.datetime("createdAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
    table.datetime("updatedAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
  });

  await knex.schema.createTable("auth_accounts", (table) => {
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
    table.datetime("createdAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
    table.datetime("updatedAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
    table.unique(["providerId", "accountId"], "auth_accounts_provider_account_unique");
  });

  await knex.schema.createTable("auth_verifications", (table) => {
    table.string("id", 255).primary();
    table.string("identifier", 255).notNullable().index();
    table.string("value", 255).notNullable();
    table.datetime("expiresAt", { precision: 3 }).notNullable().index();
    table.datetime("createdAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
    table.datetime("updatedAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
  });

  await knex.schema.createTable("auth_rate_limits", (table) => {
    table.string("id", 255).primary();
    table.string("key", 255).notNullable().unique();
    table.integer("count").notNullable();
    table.bigInteger("lastRequest").notNullable().index();
    table.datetime("createdAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
    table.datetime("updatedAt", { precision: 3 }).notNullable().defaultTo(knex.fn.now(3));
  });
};

/** @param {import("knex").Knex} knex */
exports.down = async function down(knex) {
  await knex.schema.dropTableIfExists("auth_rate_limits");
  await knex.schema.dropTableIfExists("auth_verifications");
  await knex.schema.dropTableIfExists("auth_accounts");
  await knex.schema.dropTableIfExists("user_sessions");
  await knex.schema.dropTableIfExists("users");
};
