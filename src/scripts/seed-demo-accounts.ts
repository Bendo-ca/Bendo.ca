/**
 * Bendo - Demo Accounts Seed Script
 * Creates demo accounts for testing and demonstration purposes
 *
 * Usage: npm run seed:demo
 */

// IMPORTANT: Load environment variables FIRST before any other imports
import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

// Now import other modules after env is loaded
import mongoose from "mongoose";
import User from "../models/User";
import { createDemoUser } from "../lib/users/create-demo-user";

// These accounts sit at well-known email addresses, so their passwords must
// never live in the source that ships to customers — anyone holding a copy of
// the product would otherwise hold a working administrator login for every
// deployment that ran this script. Passwords come from the environment, and the
// script refuses to run without them (see .env.example → "Demo mode").
const DEMO_ACCOUNTS = [
  {
    email: "admin@bendo.ca",
    password: process.env.NEXT_PUBLIC_DEMO_ADMIN_PASSWORD,
    firstName: "Super",
    lastName: "Admin",
    role: "admin",
    phone: "+1234567890",
    isActive: true,
    emailVerified: new Date(),
  },
  {
    email: "manager@bendo.ca",
    password: process.env.NEXT_PUBLIC_DEMO_MANAGER_PASSWORD,
    firstName: "Property",
    lastName: "Manager",
    role: "manager",
    phone: "+1234567891",
    isActive: true,
    emailVerified: new Date(),
  },
  {
    email: "tenant@bendo.ca",
    password: process.env.NEXT_PUBLIC_DEMO_TENANT_PASSWORD,
    firstName: "Demo",
    lastName: "Tenant",
    role: "tenant",
    phone: "+1234567892",
    isActive: true,
    emailVerified: new Date(),
    // Tenant-specific fields
    dateOfBirth: new Date("1990-01-01"),
    tenantStatus: "active",
    backgroundCheckStatus: "approved",
    creditScore: 720,
    employmentInfo: {
      employer: "Tech Corp",
      position: "Software Engineer",
      income: 75000,
      startDate: new Date("2020-01-01"),
    },
    emergencyContacts: [
      {
        name: "Emergency Contact",
        relationship: "Family",
        phone: "+1234567893",
        email: "emergency@example.com",
      },
    ],
  },
] as const;

function redactMongoUri(uri: string | undefined): string {
  if (!uri) return "(not set)";
  const schemeSplitIndex = uri.indexOf("://");
  if (schemeSplitIndex === -1) return "(invalid uri)";
  const scheme = uri.slice(0, schemeSplitIndex + 3);
  const rest = uri.slice(schemeSplitIndex + 3);
  const firstSlashIndex = rest.indexOf("/");
  const authorityEndIndex =
    firstSlashIndex === -1 ? rest.length : firstSlashIndex;
  const atIndex = rest.lastIndexOf("@", authorityEndIndex);
  const sanitizedRest =
    atIndex === -1 ? rest : rest.slice(atIndex + 1, rest.length);
  return `${scheme}${sanitizedRest}`;
}

/**
 * Refuse to seed unless this is explicitly a demo deployment.
 *
 * Two independent gates, because the consequence of getting this wrong is a
 * publicly-known administrator login on a database holding real tenant records:
 * the environment must not be production, and every password must be supplied
 * out-of-band. Returns a list of reasons to abort; empty means it is safe.
 */
function collectSeedBlockers(): string[] {
  const blockers: string[] = [];

  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_PRODUCTION_SEED) {
    blockers.push(
      "NODE_ENV is production. Demo accounts use well-known email addresses and " +
        "must never exist on a real deployment. Set ALLOW_PRODUCTION_SEED=1 only " +
        "if this really is a public showcase instance holding no real data."
    );
  }

  const missing = DEMO_ACCOUNTS.filter((account) => !account.password).map(
    (account) => account.email
  );
  if (missing.length > 0) {
    blockers.push(
      `No password configured for: ${missing.join(", ")}. Set ` +
        "NEXT_PUBLIC_DEMO_ADMIN_PASSWORD, NEXT_PUBLIC_DEMO_MANAGER_PASSWORD and " +
        "NEXT_PUBLIC_DEMO_TENANT_PASSWORD in .env.local (see .env.example)."
    );
  }

  return blockers;
}

/**
 * Seed demo accounts
 */
async function seedDemoAccounts() {
  let exitCode = 0;

  const blockers = collectSeedBlockers();
  if (blockers.length > 0) {
    console.error("❌ Refusing to seed demo accounts:\n");
    for (const blocker of blockers) {
      console.error(`   • ${blocker}\n`);
    }
    console.error(
      "   To create your first administrator instead, see README → " +
        '"Create Your First Admin User".'
    );
    process.exit(1);
  }

  try {
    const { default: connectDB } = await import("@/lib/mongodb");
    await connectDB();

    // Delete existing demo accounts

    const demoEmails = DEMO_ACCOUNTS.map((account) => account.email);
    const deleteResult = await User.deleteMany({ email: { $in: demoEmails } });

    // Create demo accounts

    const createdAccounts = [];
    for (const accountData of DEMO_ACCOUNTS) {
      try {
        const account = await createDemoUser(accountData as Record<string, any>);
        createdAccounts.push(account);
      } catch (error: any) {
        console.error(
          `   ❌ Failed to create ${accountData.email}:`,
          error.message
        );
      }
    }
  } catch (error: any) {
    console.error("❌ Error seeding demo accounts:", error.message);
    const message = String(error?.message || "");
    if (
      error?.name === "MongooseServerSelectionError" ||
      /Server selection timed out/i.test(message)
    ) {
      console.error("   MONGODB_URI:", redactMongoUri(process.env.MONGODB_URI));
      console.error(
        "   Expected local example: mongodb://127.0.0.1:27017/Bendo"
      );
    }
    console.error(error);
    exitCode = 1;
  } finally {
    try {
      await (await import("@/lib/mongodb")).waitForDatabaseIndexes();
      await mongoose.connection.close();
      await (await import("@/lib/mysql")).closeMySqlPool();
    } catch {}
    process.exit(exitCode);
  }
}

// Run the seed function
seedDemoAccounts();
