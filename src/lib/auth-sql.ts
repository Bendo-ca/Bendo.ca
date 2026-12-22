import { type RowDataPacket } from "mysql2/promise";

import { getMySqlPool } from "./mysql";

export interface AuthSqlUserRow extends RowDataPacket {
  id: string;
  name: string;
  email: string;
  emailVerifiedFlag: number | boolean;
  avatar?: string | null;
  role?: string | null;
  isActive?: number | boolean | null;
  isLocked?: number | boolean | null;
  tenantStatus?: string | null;
  approvalStatus?: string | null;
  deletedAt?: Date | string | null;
  passwordChangedAt?: Date | string | null;
  lastLogin?: Date | string | null;
  failedLoginAttempts?: number | null;
  lockedUntil?: Date | string | null;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  bio?: string | null;
  location?: string | null;
  city?: string | null;
  website?: string | null;
  address?: string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface AuthSqlUserInput {
  id: string;
  name: string;
  email: string;
  emailVerifiedFlag?: number | boolean;
  avatar?: string | null;
  role?: string | null;
  isActive?: number | boolean | null;
  isLocked?: number | boolean | null;
  tenantStatus?: string | null;
  approvalStatus?: string | null;
  deletedAt?: Date | string | null;
  passwordChangedAt?: Date | string | null;
  lastLogin?: Date | string | null;
  failedLoginAttempts?: number | null;
  lockedUntil?: Date | string | null;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  bio?: string | null;
  location?: string | null;
  city?: string | null;
  website?: string | null;
  address?: string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

function toBoolean(value: unknown): boolean {
  return value === true || value === 1 || value === "1";
}

function normalizeUserRow(row: AuthSqlUserRow | undefined): AuthSqlUserRow | null {
  if (!row) return null;
  return {
    ...row,
    emailVerifiedFlag: toBoolean(row.emailVerifiedFlag),
    isActive: row.isActive == null ? true : toBoolean(row.isActive),
    isLocked: row.isLocked == null ? false : toBoolean(row.isLocked),
  };
}

export async function getAuthUserById(
  userId: string,
): Promise<AuthSqlUserRow | null> {
  const [rows] = await getMySqlPool().execute<AuthSqlUserRow[]>(
    "SELECT * FROM users WHERE id = ? LIMIT 1",
    [userId],
  );
  return normalizeUserRow(rows[0]);
}

export async function getAuthUserByEmail(
  email: string,
): Promise<AuthSqlUserRow | null> {
  const [rows] = await getMySqlPool().execute<AuthSqlUserRow[]>(
    "SELECT * FROM users WHERE email = ? LIMIT 1",
    [email.toLowerCase()],
  );
  return normalizeUserRow(rows[0]);
}

/**
 * Note: `approvalStatus` is written on insert only. The approval endpoints are
 * the one place that changes it afterwards, so a profile sync can never turn a
 * pending account into an approved one.
 */
export async function upsertAuthUser(
  user: AuthSqlUserInput,
): Promise<void> {
  const pool = getMySqlPool();
  await pool.execute(
    `
      INSERT INTO users (
        id, name, email, emailVerified, emailVerifiedFlag, avatar, role, isActive, isLocked,
        tenantStatus, approvalStatus, deletedAt, passwordChangedAt, lastLogin,
        failedLoginAttempts, lockedUntil, firstName, lastName, phone,
        bio, location, city, website, address, createdAt, updatedAt
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        email = VALUES(email),
        emailVerified = VALUES(emailVerified),
        emailVerifiedFlag = VALUES(emailVerifiedFlag),
        avatar = VALUES(avatar),
        role = VALUES(role),
        isActive = VALUES(isActive),
        isLocked = VALUES(isLocked),
        tenantStatus = VALUES(tenantStatus),
        deletedAt = VALUES(deletedAt),
        passwordChangedAt = VALUES(passwordChangedAt),
        lastLogin = VALUES(lastLogin),
        failedLoginAttempts = VALUES(failedLoginAttempts),
        lockedUntil = VALUES(lockedUntil),
        firstName = VALUES(firstName),
        lastName = VALUES(lastName),
        phone = VALUES(phone),
        bio = VALUES(bio),
        location = VALUES(location),
        city = VALUES(city),
        website = VALUES(website),
        address = VALUES(address),
        updatedAt = VALUES(updatedAt)
    `,
    [
      user.id,
      user.name,
      user.email.toLowerCase(),
      toBoolean(user.emailVerifiedFlag) ? 1 : 0,
      toBoolean(user.emailVerifiedFlag) ? 1 : 0,
      user.avatar ?? null,
      user.role ?? "tenant",
      user.isActive == null ? 1 : toBoolean(user.isActive) ? 1 : 0,
      user.isLocked == null ? 0 : toBoolean(user.isLocked) ? 1 : 0,
      user.tenantStatus ?? null,
      user.approvalStatus ?? null,
      user.deletedAt ?? null,
      user.passwordChangedAt ?? null,
      user.lastLogin ?? null,
      user.failedLoginAttempts ?? 0,
      user.lockedUntil ?? null,
      user.firstName ?? null,
      user.lastName ?? null,
      user.phone ?? null,
      user.bio ?? null,
      user.location ?? null,
      user.city ?? null,
      user.website ?? null,
      user.address ?? null,
      user.createdAt ?? new Date(),
      user.updatedAt ?? new Date(),
    ],
  );
}

export async function touchAuthUserLogin(userId: string): Promise<void> {
  await getMySqlPool().execute(
    `
      UPDATE users
      SET lastLogin = NOW(3),
          failedLoginAttempts = 0,
          lockedUntil = NULL,
          isLocked = 0,
          updatedAt = NOW(3)
      WHERE id = ?
    `,
    [userId],
  );
}

export async function incrementFailedLoginAttempt(
  email: string,
): Promise<void> {
  const user = await getAuthUserByEmail(email);
  if (!user) return;

  const now = new Date();
  const lockedUntil = user.lockedUntil ? new Date(user.lockedUntil) : null;
  if (lockedUntil && lockedUntil > now) return;

  const attempts = Number(user.failedLoginAttempts ?? 0) + 1;
  const nextLock =
    attempts >= 10
      ? new Date(Date.now() + 15 * 60 * 1000)
      : null;

  await getMySqlPool().execute(
    `
      UPDATE users
      SET failedLoginAttempts = ?,
          isLocked = ?,
          lockedUntil = ?,
          updatedAt = NOW(3)
      WHERE id = ?
    `,
    [attempts, nextLock ? 1 : 0, nextLock, user.id],
  );
}
