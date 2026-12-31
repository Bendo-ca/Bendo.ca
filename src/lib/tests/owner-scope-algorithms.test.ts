import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import { UserRole } from "@/types";
import {
  loadOwnerScope,
  isOwnerScoped,
  isPathAllowedForOwner,
  ownerPropertyFilter,
  ownsProperty,
  withOwnerScope,
  type OwnerScope,
} from "@/lib/owner-scope";
import { buildPaymentQuery } from "@/lib/payment-query";

function scopeOf(...ids: Types.ObjectId[]): OwnerScope {
  return {
    userId: new Types.ObjectId().toHexString(),
    propertyIds: ids,
    propertyIdSet: new Set(ids.map((id) => String(id))),
  };
}

const subject = (ownerScope?: OwnerScope | null) => ({
  id: new Types.ObjectId().toHexString(),
  systemRole: UserRole.MANAGER,
  isAdmin: false,
  ownerScope,
});

test("owners can reach only the explicitly authorized workspace endpoint", () => {
  assert.equal(isPathAllowedForOwner("/api/workspace", "GET"), true);
  assert.equal(isPathAllowedForOwner("/api/workspace", "POST"), true);
  assert.equal(isPathAllowedForOwner("/api/workspace", "DELETE"), false);
  assert.equal(isPathAllowedForOwner("/api/workspace/private", "GET"), false);
});

test("only the manager system role is treated as an owner", () => {
  assert.equal(isOwnerScoped({ systemRole: UserRole.MANAGER, isAdmin: false }), true);
  assert.equal(isOwnerScoped({ systemRole: UserRole.ADMIN, isAdmin: true }), false);
  assert.equal(isOwnerScoped({ systemRole: UserRole.TENANT, isAdmin: false }), false);
  // Custom staff roles have no system role and keep their company-wide view.
  assert.equal(isOwnerScoped({ systemRole: null, isAdmin: false }), false);
});

test("an unrestricted caller gets no filter and owns everything", () => {
  const admin = subject(null);
  assert.deepEqual(ownerPropertyFilter(admin), {});
  assert.equal(ownsProperty(admin, new Types.ObjectId()), true);
  const query = { deletedAt: null };
  assert.equal(withOwnerScope(admin, query), query);
});

test("an owner is limited to their own property ids", () => {
  const mine = new Types.ObjectId();
  const theirs = new Types.ObjectId();
  const owner = subject(scopeOf(mine));

  assert.deepEqual(ownerPropertyFilter(owner), { propertyId: { $in: [mine] } });
  assert.deepEqual(ownerPropertyFilter(owner, "_id"), { _id: { $in: [mine] } });
  assert.equal(ownsProperty(owner, mine), true);
  assert.equal(ownsProperty(owner, String(mine)), true);
  assert.equal(ownsProperty(owner, { _id: mine, name: "populated" }), true);
  assert.equal(ownsProperty(owner, theirs), false);
  assert.equal(ownsProperty(owner, null), false);
});

test("an owner with no property matches nothing", () => {
  const owner = subject(scopeOf());
  assert.deepEqual(ownerPropertyFilter(owner), { propertyId: { $in: [] } });
  assert.equal(ownsProperty(owner, new Types.ObjectId()), false);
});

test("the owner filter is combined with the caller's query, never replaced by it", () => {
  const mine = new Types.ObjectId();
  const theirs = new Types.ObjectId();
  const owner = subject(scopeOf(mine));
  // A ?propertyId= query parameter naming someone else's property cannot widen the scope.
  const scoped = withOwnerScope(owner, { propertyId: theirs, deletedAt: null }) as {
    $and: Array<Record<string, unknown>>;
  };
  assert.equal(scoped.$and.length, 2);
  assert.deepEqual(scoped.$and[1], { propertyId: { $in: [mine] } });
});

test("payment queries are confined to the owner's properties", () => {
  const mine = new Types.ObjectId();
  const theirs = new Types.ObjectId();
  const query = buildPaymentQuery(
    { propertyId: String(theirs) },
    { id: "owner-1", ownerPropertyIds: [mine] }
  ) as { $and: Array<Record<string, unknown>> };
  assert.deepEqual(query.$and[1], { propertyId: { $in: [mine] } });

  const open = buildPaymentQuery({}, { id: "admin-1" });
  assert.equal("$and" in open, false);
});

test("owners reach their own areas and nothing company-wide", () => {
  for (const path of [
    "/api/properties",
    "/api/properties/64b000000000000000000001",
    "/api/leases/stats",
    "/api/invoices/late-fees",
    "/api/payments/record",
    "/api/tenants/options",
    "/api/dashboard/overview",
    "/api/notifications",
    "/api/user/profile",
    "/api/upload/images",
    "/api/financial-performance/overview",
    "/api/financial-performance/categories",
    "/api/accounting/expenses",
    "/api/accounting/transactions",
    "/api/reports/financial",
  ]) {
    assert.equal(isPathAllowedForOwner(path, "GET"), true, path);
  }

  for (const path of [
    "/api/admin/dashboard",
    "/api/audit",
    "/api/inquiries",
    "/api/backups",
    "/api/settings/email",
    "/api/approvals",
    "/api/propertiesX",
  ]) {
    assert.equal(isPathAllowedForOwner(path, "GET"), false, path);
  }
});

test("financial areas: owners write to their own parts only", () => {
  for (const path of [
    "/api/financial-performance/transactions",
    "/api/financial-performance/transactions/64b000000000000000000001",
    "/api/financial-performance/budgets",
    "/api/financial-performance/mortgages/64b000000000000000000001/payments",
    "/api/financial-performance/recurring",
    "/api/accounting/expenses",
  ]) {
    assert.equal(isPathAllowedForOwner(path, "POST"), true, path);
  }
  for (const path of [
    "/api/financial-performance/categories",
    "/api/financial-performance/settings",
    "/api/financial-performance/exchange-rates",
    "/api/financial-performance/exchange-rates/sync",
    "/api/financial-performance/recurring/generate",
    "/api/financial-performance/bank-connections/plaid/link-token",
    "/api/financial-performance/bank-connections/64b000000000000000000001/sync",
    "/api/accounting/revenues",
    "/api/accounting/transactions",
    "/api/reports/financial",
  ]) {
    assert.equal(isPathAllowedForOwner(path, "POST"), false, path);
  }
  assert.equal(isPathAllowedForOwner("/api/financial-performance/settings", "PUT"), false);
});

test("read-only areas stay read-only for owners", () => {
  assert.equal(isPathAllowedForOwner("/api/users", "GET"), true);
  assert.equal(isPathAllowedForOwner("/api/users", "POST"), false);
  assert.equal(isPathAllowedForOwner("/api/users/64b000000000000000000001/approval", "POST"), false);
  assert.equal(isPathAllowedForOwner("/api/announcements", "GET"), true);
  assert.equal(isPathAllowedForOwner("/api/announcements", "POST"), false);
  assert.equal(isPathAllowedForOwner("/api/roles", "PUT"), false);
});

test("SQL-only managers receive an empty legacy property scope", async () => {
  const scope = await loadOwnerScope("fixture_manager");
  assert.deepEqual(scope.propertyIds, []);
  assert.equal(scope.propertyIdSet.size, 0);
});
