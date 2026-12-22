/**
 * Adds the administrator-review state of an account to the sign-in table.
 *
 * `approvalStatus` is NULL for every account that existed before this column
 * (they stay approved) and for accounts that never need review. A
 * self-registered owner starts as 'pending' and cannot sign in until an
 * administrator sets it to 'approved'.
 *
 * Additive and safe to run on any database state.
 */

/** @param {import("knex").Knex} knex */
exports.up = async function up(knex) {
  const columns = await knex("users").columnInfo();
  if (!columns.approvalStatus) {
    await knex.schema.alterTable("users", (table) => {
      table.string("approvalStatus", 16).nullable();
    });
  }
};

/** @param {import("knex").Knex} knex */
exports.down = async function down(knex) {
  const columns = await knex("users").columnInfo();
  if (columns.approvalStatus) {
    await knex.schema.alterTable("users", (table) => {
      table.dropColumn("approvalStatus");
    });
  }
};
