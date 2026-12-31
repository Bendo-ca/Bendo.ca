import "server-only";
import type { AppSession } from "@/lib/auth";
import connectDB from "@/lib/mongodb";
import { platformRole } from "./hq-access";
import { matchesCode, ownerSecret, sessionProof } from "./hq-mfa";

type State = {
  _id: string;
  attempts: number;
  resetAt: Date;
  lastStep?: number;
  proof?: string;
  expiresAt?: Date;
};
async function store() {
  const db = await connectDB();
  if (!db) throw new Error("MFA storage unavailable");
  return db.connection.collection<State>("hq_mfa");
}

function credentials(session: AppSession) {
  if (
    !session.sessionId ||
    !platformRole(session.user)
  )
    return null;
  const id = session.user.id;
  const secret = ownerSecret(id, process.env.BENDO_HQ_TOTP_KEYS);
  return secret
    ? { id, secret, proof: sessionProof(secret, id, JSON.stringify([platformRole(session.user), session.sessionId])) }
    : null;
}

export async function hasOwnerProof(session: AppSession) {
  const c = credentials(session);
  if (!c) return false;
  const states = await store();
  return Boolean(
    await states.findOne(
      { _id: c.id, proof: c.proof, expiresAt: { $gt: new Date() } },
      { projection: { _id: 1 } },
    ),
  );
}

export async function verifyOwner(session: AppSession, code: string) {
  const c = credentials(session);
  if (!c) return "unavailable";
  const states = await store();
  const now = Date.now();
  const resetAt = new Date(now + 300_000);
  // One persisted counter per owner across sessions and service replicas.
  await states.updateOne(
    { _id: c.id },
    { $setOnInsert: { attempts: 0, resetAt } },
    { upsert: true },
  );
  await states.updateOne(
    { _id: c.id, resetAt: { $lte: new Date(now) } },
    { $set: { attempts: 0, resetAt } },
  );
  const slot = await states.updateOne(
    { _id: c.id, attempts: { $lt: 5 } },
    { $inc: { attempts: 1 } },
  );
  if (!slot.modifiedCount) return "limited";
  const step = Math.floor(now / 30_000);
  if (!(await matchesCode(c.secret, code, step))) return "invalid";
  // Only one concurrent request can consume the code. A new grant replaces the previous session.
  const result = await states.updateOne(
    {
      _id: c.id,
      $or: [{ lastStep: { $exists: false } }, { lastStep: { $lt: step } }],
    },
    {
      $set: {
        lastStep: step,
        proof: c.proof,
        expiresAt: new Date(now + 1_800_000),
        attempts: 0,
        resetAt,
      },
    },
  );
  return result.modifiedCount === 1 ? "ok" : "invalid";
}
