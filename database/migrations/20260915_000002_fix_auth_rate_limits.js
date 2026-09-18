/** @param {import("knex").Knex} knex */
exports.up = async function up(knex) {
  const columns = await knex("auth_rate_limits").columnInfo();

  await knex.schema.alterTable("auth_rate_limits", (table) => {
    if (!columns.id) table.string("id", 255).nullable();
    if (!columns.count) table.integer("count").notNullable().defaultTo(0);
  });

  if (!columns.id) {
    await knex("auth_rate_limits")
      .whereNull("id")
      .update({ id: knex.ref("key") });
    await knex.schema.alterTable("auth_rate_limits", (table) => {
      table.string("id", 255).notNullable().alter();
      table.unique(["id"], "auth_rate_limits_id_unique");
    });
  }
};

/** @param {import("knex").Knex} knex */
exports.down = async function down(knex) {
  const columns = await knex("auth_rate_limits").columnInfo();

  await knex.schema.alterTable("auth_rate_limits", (table) => {
    if (columns.id) {
      table.dropUnique(["id"], "auth_rate_limits_id_unique");
      table.dropColumn("id");
    }
    if (columns.count) table.dropColumn("count");
  });
};
