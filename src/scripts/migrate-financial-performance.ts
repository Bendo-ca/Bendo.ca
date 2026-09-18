import dotenv from "dotenv";
import path from "path";
import mongoose from "mongoose";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const APPLY = process.env.MIGRATE_APPLY === "1";

const categories = [
  ["RENT", "Rental revenue", "rental_revenue"],
  ["OTHER-INCOME", "Other property income", "other_property_revenue"],
  ["CONCESSION", "Concessions and credits", "concession_credit"],
  ["BAD-DEBT", "Bad debt", "bad_debt"],
  ["OPERATING", "Operating expenses", "operating_expense"],
  ["CAPEX", "Capital expenditures", "capital_expenditure"],
  ["MTG-PRINCIPAL", "Mortgage principal", "mortgage_principal"],
  ["MTG-INTEREST", "Mortgage interest", "mortgage_interest"],
  ["FINANCING", "Other financing costs", "other_financing_cost"],
  ["TAX", "Income tax", "tax"],
  ["OWNER-CONTRIBUTION", "Owner contributions", "owner_contribution"],
  ["OWNER-DISTRIBUTION", "Owner distributions", "owner_distribution"],
  ["DEPOSIT-LIABILITY", "Security deposit liability", "security_deposit_liability"],
  ["OVERHEAD", "Corporate overhead", "corporate_overhead"],
  ["EXCLUDED", "Excluded from reporting", "excluded"],
  ["UNCATEGORIZED", "Uncategorized", "uncategorized"],
] as const;

async function run() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not configured");
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB connection is unavailable");

  const expenseCount = await db.collection("expenses").countDocuments({
    $or: [
      { financialClassification: { $exists: false } },
      { amountMinor: { $exists: false } },
    ],
  });

  console.log(`${APPLY ? "Applying" : "Dry run"}: ${expenseCount} expense records need finance metadata`);
  console.log(`${categories.length} protected financial categories will be ensured`);
  if (!APPLY) {
    console.log("No changes made. Set MIGRATE_APPLY=1 to apply.");
    return;
  }

  const now = new Date();
  const rentSnapshotDate = new Date("2026-09-17T00:00:00.000Z");
  const categoryCollection = db.collection("financialcategories");
  for (const [code, name, classification] of categories) {
    await categoryCollection.updateOne(
      { organizationKey: SINGLE_COMPANY_KEY, code },
      {
        $set: { name, classification, active: true, system: true, updatedAt: now },
        $setOnInsert: {
          organizationKey: SINGLE_COMPANY_KEY,
          code,
          description: "Bendo system category",
          displayOrder: categories.findIndex((item) => item[0] === code),
          createdAt: now,
        },
      },
      { upsert: true },
    );
  }

  const cursor = db.collection("expenses").find({
    $or: [
      { financialClassification: { $exists: false } },
      { amountMinor: { $exists: false } },
    ],
  });
  for await (const expense of cursor) {
    await db.collection("expenses").updateOne(
      { _id: expense._id },
      {
        $set: {
          financialClassification:
            expense.financialClassification ?? "uncategorized",
          amountMinor:
            expense.amountMinor ?? Math.round(Number(expense.amount || 0) * 100),
          taxMinor: expense.taxMinor ?? 0,
          currency: expense.currency ?? "CAD",
          valueKind: expense.valueKind ?? "actual",
          accountingStatus: expense.accountingStatus ?? "draft",
        },
      },
    );
  }

  const entryCursor = db.collection("financialentries").find({ baseCurrency: { $exists: false } });
  for await (const entry of entryCursor) {
    await db.collection("financialentries").updateOne(
      { _id: entry._id },
      { $set: {
        baseCurrency: entry.currency || "CAD",
        exchangeRateMicros: 1_000_000,
        exchangeRateSource: "migration_identity",
        exchangeRateDate: entry.transactionDate || now,
        baseAmountBeforeTaxMinor: entry.amountBeforeTaxMinor || 0,
        baseTaxMinor: entry.taxMinor || 0,
        baseTotalMinor: entry.totalMinor || 0,
        baseAmountPaidMinor: entry.amountPaidMinor || 0,
      } },
    );
  }

  const properties = db.collection("properties").find({ deletedAt: null, units: { $exists: true } });
  for await (const property of properties) {
    const createdBy = property.ownerId || property.managerId;
    if (!createdBy) continue;
    for (const unit of property.units || []) {
      if (!unit._id) continue;
      await db.collection("unitfinancialperiods").updateOne(
        { organizationKey: SINGLE_COMPANY_KEY, propertyId: property._id, unitId: unit._id, effectiveFrom: rentSnapshotDate },
        { $setOnInsert: {
          monthlyRentMinor: Math.round(Number(unit.rentAmount || 0) * 100),
          currency: "CAD",
          rentable: unit.status !== "unavailable",
          source: "migration",
          notes: "Opening rent snapshot created during Financial Performance migration",
          createdBy,
          createdAt: now,
          updatedAt: now,
        } },
        { upsert: true },
      );
    }
  }

  async function ensureIndex(
    collectionName: string,
    key: Record<string, 1 | -1>,
    options: { unique?: boolean; partialFilterExpression?: Record<string, unknown> } = {},
  ) {
    const collection = db!.collection(collectionName);
    const existing = await collection.listIndexes().toArray();
    const sameKey = existing.find(
      (index) => JSON.stringify(index.key) === JSON.stringify(key),
    );
    if (sameKey) {
      if (Boolean(sameKey.unique) !== Boolean(options.unique)) {
        throw new Error(`Index ${sameKey.name} on ${collectionName} has incompatible uniqueness`);
      }
      return;
    }
    await collection.createIndex(key, options);
  }

  await ensureIndex("financialcategories", { organizationKey: 1, code: 1 }, { unique: true });
  await ensureIndex("financialentries", { organizationKey: 1, propertyId: 1, transactionDate: -1 });
  await ensureIndex("mortgages", { organizationKey: 1, propertyId: 1, status: 1 });
  await ensureIndex("mortgagepayments", { organizationKey: 1, mortgageId: 1, scheduledDate: 1 }, { unique: true });
  await ensureIndex("capitalprojects", { organizationKey: 1, propertyId: 1, status: 1 });
  await ensureIndex("financialbudgets", { organizationKey: 1, propertyId: 1, year: 1, version: 1 }, { unique: true });
  await ensureIndex("unitfinancialperiods", { organizationKey: 1, propertyId: 1, unitId: 1, effectiveFrom: 1 }, { unique: true });
  await ensureIndex("cashaccounts", { organizationKey: 1, propertyId: 1, active: 1 });
  await ensureIndex("cashaccounts", { organizationKey: 1, bankConnectionId: 1, externalAccountId: 1 }, { unique: true, partialFilterExpression: { externalAccountId: { $type: "string" } } });
  await ensureIndex("banktransactions", { organizationKey: 1, cashAccountId: 1, providerTransactionId: 1 }, { unique: true });
  await ensureIndex("exchangerates", { organizationKey: 1, baseCurrency: 1, quoteCurrency: 1, rateDate: 1 }, { unique: true });
  await ensureIndex("vendors", { organizationKey: 1, name: 1 }, { unique: true });
  await ensureIndex("recurringfinancialentries", { organizationKey: 1, status: 1, nextGenerationDate: 1 });
  await ensureIndex("bankconnections", { organizationKey: 1, provider: 1, externalConnectionId: 1 }, { unique: true });
  await ensureIndex("financialautomationstates", { key: 1 }, { unique: true });
  console.log("Financial Performance migration completed.");
}

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => mongoose.disconnect());
