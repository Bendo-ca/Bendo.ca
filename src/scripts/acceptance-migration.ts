import assert from "node:assert/strict";
import { Types } from "mongoose";
import connectDB, {
  disconnectDB,
  waitForDatabaseIndexes,
} from "../lib/mongodb";
import { copyResidentialToEngine } from "../lib/portfolio/copy-server";
import { getAuthUserById } from "../lib/auth-sql";

async function main() {
  const ownerId = process.argv[2];
  assert.equal(process.env.HQ_TEST_ONLY, "1");
  assert.match(
    process.env.MONGODB_URI ?? "",
    /^mongodb:\/\/127\.0\.0\.1:\d+\/(bendo_journey|bendo_hq_test)\?replicaSet=\w+$/,
  );
  assert.equal(process.env.MYSQL_HOST, "127.0.0.1");
  assert.match(ownerId, /^[a-f0-9]{24}$/);
  const owner = await getAuthUserById(ownerId);
  assert.match(owner?.email ?? "", /^accept-\d+-1@e2e\.example$/);
  const db = (await connectDB())?.connection.db;
  assert.ok(db);
  assert.equal(
    await db
      .collection("properties")
      .countDocuments({ ownerId: new Types.ObjectId(ownerId) }),
    0,
  );
  const propertyId = new Types.ObjectId();
  await db
    .collection("properties")
    .insertOne({
      _id: propertyId,
      ownerId: new Types.ObjectId(ownerId),
      name: "Migration probe",
      type: "apartment",
      units: [],
      address: {},
      createdAt: new Date(),
    });
  const invoices = [
    [140050, 3025],
    [9999, 9999],
    [120000, 0],
  ].map(([billed, paid]) => ({
    _id: new Types.ObjectId(),
    propertyId,
    invoiceNumber: "AC-" + propertyId + "-" + billed,
    totalAmount: billed / 100,
    amountPaid: paid / 100,
    status: paid === billed ? "paid" : "pending",
    category: "rent",
    dueDate: new Date(),
  }));
  await db.collection("invoices").insertMany(invoices);
  const refs = invoices.map((i) => "legacy:Invoice:" + i._id);
  let first: string[] = [];
  for (const pass of [1, 2]) {
    const report = await copyResidentialToEngine({ apply: true, ownerId });
    assert.deepEqual(report.errors, []);
    assert.equal(report.owners, 1);
    if (pass === 2)
      for (const count of Object.values(report.counts))
        assert.equal(count.toCreate, 0);
    const charges = await db
      .collection("sector_charges")
      .find({ reference: { $in: refs } })
      .sort({ reference: 1 })
      .toArray();
    assert.equal(charges.length, 3);
    assert.deepEqual(
      charges.map((c) => c.reference),
      refs,
    );
    assert.deepEqual(
      charges.map((c) => [c.amountCents, c.paidCents]),
      [
        [140050, 3025],
        [9999, 9999],
        [120000, 0],
      ],
    );
    assert.equal(
      charges.reduce((sum, c) => sum + c.amountCents - c.paidCents, 0),
      257025,
    );
    const ids = charges.map((c) => String(c._id));
    if (pass === 1) first = ids;
    else assert.deepEqual(ids, first);
  }
  console.log("Residential balances and duplicate-free rerun passed");
  await waitForDatabaseIndexes();
}
main()
  .then(async () => {
    await disconnectDB();
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
