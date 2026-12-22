import "server-only";

import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { getSessionCookie } from "better-auth/cookies";
import { ObjectId } from "mongodb";
import bcrypt from "bcryptjs";
import type { RowDataPacket } from "mysql2/promise";

import { UserRole } from "@/types";
import { extractIpAddress, parseUserAgent } from "./session-tracker";
import { auditService } from "./audit-service";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password-policy";
import { isLockActive } from "./lockout-policy";
import {
  getAuthUserById,
  incrementFailedLoginAttempt,
  touchAuthUserLogin,
} from "./auth-sql";
import { getMySqlPool } from "./mysql";

/**
 * Better Auth server instance.
 *
 * The auth backend now sits on MySQL while the wider property-management data
 * layer is still Mongo-backed. That makes auth the first real SQL cutover while
 * keeping the rest of the app alive during the transition.
 */

const BCRYPT_ROUNDS = 12;
const SESSION_EXPIRES_IN_SECONDS = 60 * 60 * 24 * 30;
const SESSION_UPDATE_AGE_SECONDS = 60 * 60 * 24;

const APP_BASE_URL =
  process.env.BETTER_AUTH_URL ??
  process.env.NEXTAUTH_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  "http://localhost:3000";

const socialProviders: Record<string, unknown> = {};

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  socialProviders.google = {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  };
}

if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
  socialProviders.github = {
    clientId: process.env.GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_CLIENT_SECRET,
  };
}

export const auth = betterAuth({
  appName: "Bendo",
  secret:
    process.env.BETTER_AUTH_SECRET ??
    process.env.AUTH_SECRET ??
    process.env.NEXTAUTH_SECRET,
  baseURL: APP_BASE_URL,
  database: getMySqlPool(),
  advanced: {
    database: {
      generateId: () => new ObjectId().toString(),
    },
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    requireEmailVerification: false,
    autoSignIn: false,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    password: {
      hash: async (password) => bcrypt.hash(password, BCRYPT_ROUNDS),
      verify: async ({ password, hash }) => {
        if (await bcrypt.compare(password, hash)) return true;
        await assertSchemaMigrated();
        return false;
      },
    },
  },
  socialProviders,
  user: {
    modelName: "users",
    fields: {
      image: "avatar",
    },
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: UserRole.TENANT,
        input: false,
      },
      isActive: { type: "boolean", required: false, defaultValue: true, input: false },
      isLocked: { type: "boolean", required: false, defaultValue: false, input: false },
      tenantStatus: { type: "string", required: false, input: false },
      deletedAt: { type: "date", required: false, input: false },
      passwordChangedAt: { type: "date", required: false, input: false },
      lastLogin: { type: "date", required: false, input: false },
      failedLoginAttempts: { type: "number", required: false, input: false },
      lockedUntil: { type: "date", required: false, input: false },
      firstName: { type: "string", required: false },
      lastName: { type: "string", required: false },
      phone: { type: "string", required: false },
      bio: { type: "string", required: false },
      location: { type: "string", required: false },
      city: { type: "string", required: false },
      website: { type: "string", required: false },
      address: { type: "string", required: false },
    },
  },
  session: {
    modelName: "sessions",
    expiresIn: SESSION_EXPIRES_IN_SECONDS,
    updateAge: SESSION_UPDATE_AGE_SECONDS,
    additionalFields: {
      deviceType: { type: "string", required: false, input: false },
      browser: { type: "string", required: false, input: false },
      os: { type: "string", required: false, input: false },
    },
  },
  account: {
    modelName: "accounts",
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
      allowDifferentEmails: false,
    },
  },
  verification: { modelName: "verifications" },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    storage: "database",
    modelName: "auth_rate_limits",
    customRules: {
      "/sign-in/email": { window: 300, max: 10 },
      "/sign-up/email": { window: 3600, max: 5 },
      "/forget-password": { window: 3600, max: 5 },
      "/reset-password": { window: 3600, max: 10 },
    },
  },
  trustedOrigins: Array.from(
    new Set([APP_BASE_URL, process.env.NEXT_PUBLIC_APP_URL].filter(Boolean)),
  ) as string[],
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const user = await getAuthUserById(String(session.userId));
          if (!user) throw new APIError("FORBIDDEN", { message: "Account not found" });
          if (user.deletedAt)
            throw new APIError("FORBIDDEN", { message: "Account not found" });
          if (user.isActive === false)
            throw new APIError("FORBIDDEN", { message: "Account is deactivated" });

          if (
            isLockActive(
              Boolean(user.isLocked),
              user.lockedUntil ? new Date(user.lockedUntil) : null,
            )
          ) {
            throw new APIError("FORBIDDEN", {
              message: user.lockedUntil
                ? "Account is temporarily locked after too many failed sign-in attempts"
                : "Account is blocked. Please contact an administrator",
            });
          }

          // A self-registered owner waits for an administrator. Accounts
          // created before the review existed have no value and stay in.
          if (user.approvalStatus === "pending") {
            throw new APIError("FORBIDDEN", {
              message:
                "Your account is pending approval by an administrator. You will receive an email as soon as it is reviewed",
            });
          }
          if (user.approvalStatus === "rejected") {
            throw new APIError("FORBIDDEN", {
              message: "Your account request was not approved",
            });
          }

          if (
            user.role === UserRole.TENANT &&
            (!user.tenantStatus || PENDING_TENANT_STATUSES.has(user.tenantStatus))
          ) {
            throw new APIError("FORBIDDEN", {
              message: "Your application is still pending approval",
            });
          }

          if (user.role === UserRole.TENANT && user.tenantStatus === "terminated") {
            throw new APIError("FORBIDDEN", {
              message: "Your tenancy application was not approved",
            });
          }

          const { deviceType, browser, os } = parseUserAgent(session.userAgent);
          return { data: { ...session, deviceType, browser, os } };
        },
        after: async (session) => {
          try {
            const user = await getAuthUserById(String(session.userId));
            await auditService.logLogin(String(session.userId), {
              userId: String(session.userId),
              userEmail: user?.email ?? undefined,
              userRole: user?.role ?? undefined,
              ipAddress: session.ipAddress || undefined,
              userAgent: session.userAgent || undefined,
            });

            await touchAuthUserLogin(String(session.userId));
          } catch (error) {
            console.error("Failed to audit login:", error);
          }
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/change-password") {
        throw new APIError("FORBIDDEN", {
          message: "Password changes go through the account settings screen",
        });
      }

      if (ctx.path !== "/sign-out") return;
      try {
        const raw = ctx.headers ? getSessionCookie(ctx.headers) : null;
        if (!raw) return;

        const token = raw.split(".")[0];
        interface SessionLookupRow extends RowDataPacket {
          userId: string;
        }
        const [rows] = await getMySqlPool().execute<SessionLookupRow[]>(
          "SELECT userId FROM sessions WHERE token = ? LIMIT 1",
          [token],
        );
        const row = rows[0];
        if (!row?.userId) return;

        const user = await getAuthUserById(row.userId);
        await auditService.logLogout(String(row.userId), {
          userId: String(row.userId),
          userEmail: user?.email ?? undefined,
          userRole: user?.role ?? undefined,
          ipAddress: extractIpAddress(ctx.headers as Headers),
          userAgent: ctx.headers?.get("user-agent") ?? undefined,
        });
      } catch (error) {
        console.error("Failed to audit logout:", error);
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      try {
        const returned = ctx.context.returned;
        const failed = returned instanceof APIError;

        if (ctx.path === "/sign-in/email" && failed) {
          const email =
            typeof ctx.body?.email === "string" ? ctx.body.email : "unknown";
          const reason = String(returned.body?.message ?? "Sign-in refused");
          await auditService.logLoginFailed(email, reason, {
            ipAddress: extractIpAddress(ctx.headers as Headers),
            userAgent: ctx.headers?.get("user-agent") ?? undefined,
          });

          if (returned.statusCode === 401) {
            await incrementFailedLoginAttempt(email);
          }
        }
      } catch (error) {
        console.error("Failed to audit auth event:", error);
      }
    }),
  },
  plugins: [nextCookies()],
});

const PENDING_TENANT_STATUSES = new Set([
  "application_submitted",
  "under_review",
]);

async function assertSchemaMigrated(): Promise<void> {
  return;
}
