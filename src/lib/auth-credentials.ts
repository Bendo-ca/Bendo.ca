import "server-only";

import bcrypt from "bcryptjs";
import type { RowDataPacket } from "mysql2/promise";

import { getMySqlPool } from "./mysql";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  WeakPasswordError,
  validatePasswordStrength,
} from "./password-policy";

export {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  WeakPasswordError,
  validatePasswordStrength,
};

const BCRYPT_ROUNDS = 12;
const CREDENTIAL_PROVIDER = "credential";

function normalizeUserId(userId: string | { toString(): string }): string {
  return typeof userId === "string" ? userId : userId.toString();
}

async function upsertCredentialRow(
  userId: string,
  passwordHash: string,
): Promise<void> {
  const now = new Date();
  await getMySqlPool().execute(
    `
      INSERT INTO auth_accounts (
        id, userId, accountId, providerId, password, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        password = VALUES(password),
        updatedAt = VALUES(updatedAt)
    `,
    [userId, userId, userId, CREDENTIAL_PROVIDER, passwordHash, now, now],
  );
}

async function deleteCredentialRows(userId: string): Promise<void> {
  await getMySqlPool().execute(
    "DELETE FROM auth_accounts WHERE providerId = ? AND accountId = ?",
    [CREDENTIAL_PROVIDER, userId],
  );
}

async function deleteSessionRows(userId: string): Promise<number> {
  const [result] = await getMySqlPool().execute<any>(
    "DELETE FROM user_sessions WHERE userId = ?",
    [userId],
  );
  return Number(result?.affectedRows ?? 0);
}

interface PasswordRow extends RowDataPacket {
  password?: string | null;
}

/**
 * Replace a user's password and revoke existing sessions unless explicitly told
 * not to. The MySQL auth tables are now authoritative; the Mongo update keeps
 * the older shadow profile in sync during the migration.
 */
export async function setUserPassword(
  userId: string | { toString(): string },
  plaintextPassword: string,
  options: { revokeSessions?: boolean } = {},
): Promise<void> {
  const { revokeSessions = true } = options;

  const weakness = validatePasswordStrength(plaintextPassword);
  if (weakness) throw new WeakPasswordError(weakness);

  const hash = await bcrypt.hash(plaintextPassword, BCRYPT_ROUNDS);
  const now = new Date();

  const normalizedUserId = normalizeUserId(userId);

  await upsertCredentialRow(normalizedUserId, hash);

  await getMySqlPool().execute(
    "UPDATE users SET passwordChangedAt = ?, updatedAt = ? WHERE id = ?",
    [now, now, normalizedUserId],
  );

  if (revokeSessions) {
    await revokeAllUserSessions(normalizedUserId);
  }
}

export async function deleteUserCredentials(
  userId: string | { toString(): string },
): Promise<void> {
  const normalizedUserId = normalizeUserId(userId);
  await deleteCredentialRows(normalizedUserId);
  await deleteSessionRows(normalizedUserId);
}

export async function verifyUserPassword(
  userId: string | { toString(): string },
  plaintextPassword: string,
): Promise<boolean> {
  const normalizedUserId = normalizeUserId(userId);
  const [rows] = await getMySqlPool().execute<PasswordRow[]>(
    `
      SELECT password
      FROM auth_accounts
      WHERE providerId = ? AND accountId = ?
      LIMIT 1
    `,
    [CREDENTIAL_PROVIDER, normalizedUserId],
  );

  const hash = rows[0]?.password;
  if (typeof hash !== "string" || hash.length === 0) return false;
  return bcrypt.compare(plaintextPassword, hash);
}

export async function hasPasswordCredential(
  userId: string | { toString(): string },
): Promise<boolean> {
  const normalizedUserId = normalizeUserId(userId);
  const [rows] = await getMySqlPool().execute<PasswordRow[]>(
    `
      SELECT password
      FROM auth_accounts
      WHERE providerId = ? AND accountId = ?
      LIMIT 1
    `,
    [CREDENTIAL_PROVIDER, normalizedUserId],
  );

  return typeof rows[0]?.password === "string" && rows[0].password.length > 0;
}

export async function revokeAllUserSessions(
  userId: string | { toString(): string },
): Promise<number> {
  return deleteSessionRows(normalizeUserId(userId));
}
