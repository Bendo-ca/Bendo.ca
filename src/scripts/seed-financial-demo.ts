import dotenv from "dotenv";
import path from "path";
import mongoose from "mongoose";
import {
  CapitalProject,
  FinancialBudget,
  FinancialCategory,
  FinancialEntry,
  Mortgage,
  MortgagePayment,
  Property,
} from "@/models";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Financial demonstration data cannot be seeded in production");
  }
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not configured");
  await mongoose.connect(process.env.MONGODB_URI);
  const property = await Property.findOne({ deletedAt: null });
  if (!property) {
    console.log("No property found. Run the regular demo-data seeder first.");
    return;
  }
  const userId = property.ownerId || property.managerId;
  if (!userId) throw new Error("The demonstration property has no owner or manager");
  const categories = await FinancialCategory.find({ organizationKey: SINGLE_COMPANY_KEY });
  const category = (classification: string) => categories.find((item) => item.classification === classification);
  if (!category("owner_contribution")) {
    throw new Error("Run the Financial Performance migration before seeding demonstration data");
  }

  const mortgage = await Mortgage.findOneAndUpdate(
    { organizationKey: SINGLE_COMPANY_KEY, propertyId: property._id, name: "Demo first mortgage" },
    {
      $setOnInsert: {
        organizationKey: SINGLE_COMPANY_KEY,
        propertyId: property._id,
        lenderName: "Demo Credit Union",
        name: "Demo first mortgage",
        originalPrincipalMinor: 350_000_00,
        currentPrincipalMinor: 342_810_00,
        annualRateBasisPoints: 489,
        interestType: "fixed",
        compoundingConvention: "semi_annual_not_in_advance",
        paymentFrequency: "monthly",
        regularPaymentMinor: 2_020_00,
        amortizationMonths: 300,
        originalTermMonths: 60,
        startDate: new Date("2025-01-01T12:00:00Z"),
        firstPaymentDate: new Date("2025-02-01T12:00:00Z"),
        termMaturityDate: new Date("2029-12-31T12:00:00Z"),
        renewalDate: new Date("2029-12-01T12:00:00Z"),
        status: "active",
        currency: "CAD",
        escrowMinor: 0,
        insuranceIncludedMinor: 0,
        propertyTaxIncludedMinor: 0,
        attachmentIds: [],
        createdBy: userId,
        updatedBy: userId,
      },
    },
    { upsert: true, new: true },
  );

  for (let month = 0; month < 6; month++) {
    const date = new Date(Date.UTC(2026, month, 1, 12));
    await MortgagePayment.updateOne(
      { organizationKey: SINGLE_COMPANY_KEY, mortgageId: mortgage._id, scheduledDate: date },
      {
        $setOnInsert: {
          organizationKey: SINGLE_COMPANY_KEY,
          propertyId: property._id,
          mortgageId: mortgage._id,
          scheduledDate: date,
          paymentDate: date,
          totalMinor: 2_020_00,
          principalMinor: 610_00 + month * 3_00,
          interestMinor: 1_410_00 - month * 3_00,
          feesMinor: 0,
          propertyTaxEscrowMinor: 0,
          insuranceEscrowMinor: 0,
          additionalPrincipalMinor: 0,
          status: "paid",
          valueKind: "actual",
          source: "demo",
          attachmentIds: [],
          createdBy: userId,
        },
      },
      { upsert: true },
    );
  }

  const project = await CapitalProject.findOneAndUpdate(
    { organizationKey: SINGLE_COMPANY_KEY, propertyId: property._id, name: "Demo heating system replacement" },
    {
      $setOnInsert: {
        organizationKey: SINGLE_COMPANY_KEY,
        propertyId: property._id,
        name: "Demo heating system replacement",
        description: "Replace the aging central heating equipment.",
        categoryId: category("capital_expenditure")?._id,
        status: "in_progress",
        plannedStartDate: new Date("2026-05-01T12:00:00Z"),
        plannedCompletionDate: new Date("2026-07-31T12:00:00Z"),
        approvedBudgetMinor: 28_000_00,
        committedMinor: 24_500_00,
        invoicedMinor: 12_000_00,
        paidMinor: 6_000_00,
        vendorName: "Demo Mechanical Ltd.",
        expectedUsefulLifeMonths: 180,
        salvageValueMinor: 0,
        attachmentIds: [],
        createdBy: userId,
      },
    },
    { upsert: true, new: true },
  );

  const year = new Date().getUTCFullYear();
  await FinancialBudget.updateOne(
    { organizationKey: SINGLE_COMPANY_KEY, propertyId: property._id, year, version: 1 },
    {
      $setOnInsert: {
        organizationKey: SINGLE_COMPANY_KEY,
        propertyId: property._id,
        year,
        name: `${year} approved operating budget`,
        version: 1,
        status: "approved",
        currency: "CAD",
        lines: [
          { categoryId: category("rental_revenue")!._id, classification: "rental_revenue", monthlyMinor: Array(12).fill(12_000_00) },
          { categoryId: category("operating_expense")!._id, classification: "operating_expense", monthlyMinor: Array(12).fill(4_500_00) },
          { categoryId: category("capital_expenditure")!._id, classification: "capital_expenditure", monthlyMinor: [0, 0, 0, 0, 6_000_00, 12_000_00, 10_000_00, 0, 0, 0, 0, 0] },
        ],
        createdBy: userId,
        approvedBy: userId,
        approvedAt: new Date(),
      },
    },
    { upsert: true },
  );

  for (const entry of [
    { key: "owner-contribution", category: "owner_contribution", type: "owner_contribution", description: "Demo owner contribution", amount: 15_000_00 },
    { key: "owner-distribution", category: "owner_distribution", type: "owner_distribution", description: "Demo owner distribution", amount: 2_500_00 },
    { key: "capex-payment", category: "capital_expenditure", type: "capital_expenditure", description: "Demo project progress payment", amount: 6_000_00, capitalProjectId: project._id },
  ]) {
    await FinancialEntry.updateOne(
      { organizationKey: SINGLE_COMPANY_KEY, recurringKey: `demo-${entry.key}` },
      {
        $setOnInsert: {
          organizationKey: SINGLE_COMPANY_KEY,
          propertyId: property._id,
          categoryId: category(entry.category)!._id,
          classification: entry.category,
          transactionType: entry.type,
          description: entry.description,
          transactionDate: new Date(Date.UTC(year, 4, 15, 12)),
          paymentDate: new Date(Date.UTC(year, 4, 15, 12)),
          amountBeforeTaxMinor: entry.amount,
          taxMinor: 0,
          totalMinor: entry.amount,
          amountPaidMinor: entry.amount,
          currency: "CAD",
          status: "posted",
          basis: "cash",
          valueKind: "actual",
          source: "demo",
          recurringKey: `demo-${entry.key}`,
          capitalProjectId: entry.capitalProjectId,
          attachmentIds: [],
          createdBy: userId,
          approvedBy: userId,
          approvedAt: new Date(),
          postedAt: new Date(),
        },
      },
      { upsert: true },
    );
  }
  console.log(`Financial demonstration data is ready for ${property.name}.`);
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => mongoose.disconnect());
