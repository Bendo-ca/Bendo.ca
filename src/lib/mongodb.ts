import mongoose from "mongoose";

// Disable buffering globally so queries fail immediately or switch to MySQL when MongoDB is offline
mongoose.set("bufferCommands", false);

const MONGODB_URI =
  process.env.MONGODB_URI ||
  (process.env.MONGODB_DB
    ? `mongodb://localhost:27017/${process.env.MONGODB_DB}`
    : "mongodb://localhost:27017/PropertyPro");

// Don't throw error in development if MongoDB is not available
if (!process.env.MONGODB_URI && process.env.NODE_ENV === "production") {
  throw new Error(
    "Please define the MONGODB_URI environment variable inside .env.local",
  );
}

let cached = global.mongoose;
const backgroundIndexTasks: Promise<unknown>[] = [];

if (!cached) {
  cached = global.mongoose = { conn: null, promise: null };
}

async function connectDB() {
  if (!process.env.MONGODB_URI && process.env.NODE_ENV !== "production") {
    // MySQL / Prisma mode in local development
    return null;
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 1000, // Quick 1s timeout when MongoDB is not running (using MySQL)
      socketTimeoutMS: 5000,
      connectTimeoutMS: 1000,
      family: 4,
    };

    cached.promise = mongoose
      .connect(MONGODB_URI, opts)
      .then((mongoose) => {
        return mongoose;
      })
      .catch((error) => {
        console.warn("⚠️ Local MongoDB connection omitted (using MySQL/Prisma):", error.message);
        cached.promise = null;
        return null as any;
      });
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    return null;
  }

  if (!cached.conn || mongoose.connection.readyState !== 1) {
    return null;
  }

  if (process.env.NEXT_PHASE === "phase-production-build") {
    return cached.conn;
  }

  // Ensure the Payment collection's unique idempotency indexes (per-gateway
  // transaction refs) exist, and drop the retired rent-obligation uniqueness
  // key. These are the DB-level double-charge backstops. They were previously
  // created only lazily inside the payment-gateway routes, so a deployment
  // that recorded a non-gateway payment first had no protection.
  // ensurePaymentIndexes() is idempotent and self-guards to run its work once
  // per process, so calling it on every connect is effectively free.
  // Fire-and-forget: index builds must not add latency to (or fail)
  // request-path connections — the critical gateway routes still await it
  // themselves.
  backgroundIndexTasks.push(import("@/models/Payment")
    .then(({ ensurePaymentIndexes }) => ensurePaymentIndexes())
    .catch((error) => {
      console.error("Failed to ensure payment indexes on connect:", error);
    }));

  // Same treatment for the Invoice unique rent-period index — the DB-level
  // backstop against double-billing a lease's rent period.
  backgroundIndexTasks.push(import("@/models/Invoice")
    .then(({ ensureInvoiceIndexes }) => ensureInvoiceIndexes())
    .catch((error) => {
      console.error("Failed to ensure invoice indexes on connect:", error);
    }));

  // Human-readable lease numbers are user-facing identifiers and must remain
  // unique even when multiple app instances create leases concurrently.
  backgroundIndexTasks.push(import("@/models/Lease")
    .then(({ ensureLeaseIndexes }) => ensureLeaseIndexes())
    .catch((error) => {
      console.error("Failed to ensure lease indexes on connect:", error);
    }));

  // A Payment can have only one full-refund movement. Refund callers await
  // this index as well; the background build makes it ready before first use.
  backgroundIndexTasks.push(import("@/models/PaymentRefund")
    .then(({ ensurePaymentRefundIndexes }) => ensurePaymentRefundIndexes())
    .catch((error) => {
      console.error(
        "Failed to ensure payment refund indexes on connect:",
        error,
      );
    }));

  backgroundIndexTasks.push(import("@/models/SecurityDeposit")
    .then(({ ensureSecurityDepositIndexes }) => ensureSecurityDepositIndexes())
    .catch((error) => {
      console.error(
        "Failed to ensure security deposit indexes on connect:",
        error,
      );
    }));

  return cached.conn;
}

export default connectDB;

/** Scripts that close the shared connection must let background index builds finish first. */
export async function waitForDatabaseIndexes(): Promise<void> {
  await Promise.allSettled(backgroundIndexTasks);
}

// Export alias for compatibility
export { connectDB as connectToDatabase };

/**
 * Safe connection that doesn't throw errors in development
 */
export async function connectDBSafe() {
  try {
    return await connectDB();
  } catch (error) {
    console.warn(
      "⚠️ MongoDB connection failed, running in offline mode:",
      error instanceof Error ? error.message : String(error),
    );
    return null;
  }
}

/**
 * Disconnect from MongoDB
 * Useful for testing or graceful shutdowns
 */
export async function disconnectDB() {
  if (cached.conn) {
    await mongoose.disconnect();
    cached.conn = null;
    cached.promise = null;
  }
}

/**
 * Check if MongoDB is connected
 */
export function isConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

/**
 * Get connection status
 */
export function getConnectionStatus(): string {
  const states = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };
  return (
    states[mongoose.connection.readyState as keyof typeof states] || "unknown"
  );
}

// Handle connection events
mongoose.connection.on("connected", () => {});

mongoose.connection.on("error", (err) => {
  console.error("🔴 Mongoose connection error:", err);
});

mongoose.connection.on("disconnected", () => {});

// Handle process termination
process.on("SIGINT", async () => {
  await mongoose.connection.close();

  process.exit(0);
});
