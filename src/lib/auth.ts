import "server-only";

import { cache } from "react";
import { headers } from "next/headers";

import { auth as betterAuth } from "./better-auth";
import { getAuthUserById } from "./auth-sql";
import { UserRole } from "@/types";
import { isLockActive } from "./lockout-policy";
import { isHqOwner } from "./platform/hq-access";
import { hasOwnerProof } from "./platform/hq-mfa-server";
import {
  isAdminRole,
  isManagerRole,
  isTenantRole,
} from "./role-utils";

export interface AppSessionUser {
  id: string;
  email: string;
  role: string;
  isActive: boolean;
  name?: string;
  firstName?: string;
  lastName?: string;
  avatar?: string;
  bio?: string;
  location?: string;
  city?: string;
  website?: string;
  address?: string;
  phone?: string;
  createdAt?: Date;
}

export interface AppSession {
  user: AppSessionUser;
  sessionId?: string;
  expires?: string;
}

// Only the MFA challenge and login routing may use the password-only session.
export const primarySession = cache(async (): Promise<AppSession | null> => {
  const result = await betterAuth.api.getSession({
    headers: await headers(),
  });

  if (!result?.user) return null;

  const userId = String(result.user.id);
  const session: AppSession = {
    user: {
      id: userId,
      email: result.user.email ?? "",
      role: (result.user as { role?: string }).role ?? UserRole.TENANT,
      isActive: Boolean((result.user as { isActive?: boolean | number }).isActive !== false),
    },
    sessionId: result.session?.id ? String(result.session.id) : undefined,
    expires: result.session?.expiresAt
      ? new Date(result.session.expiresAt).toISOString()
      : undefined,
  };

  try {
    const dbUser = await getAuthUserById(userId);
    if (!dbUser) {
      session.user.isActive = false;
      return session;
    }

    session.user.role = dbUser.role ?? UserRole.TENANT;
    session.user.isActive = Boolean(dbUser.isActive ?? false) && !dbUser.deletedAt;
    if (
      isLockActive(
        Boolean(dbUser.isLocked),
        dbUser.lockedUntil ? new Date(dbUser.lockedUntil) : null,
      )
    ) {
      session.user.isActive = false;
    }

    session.user.firstName = dbUser.firstName ?? undefined;
    session.user.lastName = dbUser.lastName ?? undefined;
    session.user.name = `${dbUser.firstName || ""} ${dbUser.lastName || ""}`.trim();
    session.user.avatar = dbUser.avatar ?? undefined;
    session.user.bio = dbUser.bio ?? undefined;
    session.user.location = dbUser.location ?? undefined;
    session.user.city = dbUser.city ?? undefined;
    session.user.website = dbUser.website ?? undefined;
    session.user.address = dbUser.address ?? undefined;
    session.user.phone = dbUser.phone ?? undefined;
    session.user.createdAt = dbUser.createdAt ? new Date(dbUser.createdAt) : undefined;
  } catch (error) {
    console.error("Session user fetch error:", error);
    // Never authorize a cached role when the live account check fails.
    return null;
  }

  return session;
});

export const auth = cache(async (): Promise<AppSession | null> => {
  const session = await primarySession();
  if (!session?.user.isActive) return null;
  const owners = process.env.BENDO_HQ_OWNER_IDS;
  if (isAdminRole(session.user.role)) {
    if (!isHqOwner(session.user, owners) || !await hasOwnerProof(session)) return null;
  }
  return session;
});

export { betterAuth };

export function isAdmin(userRole: string): boolean {
  return isAdminRole(userRole);
}

export function canManageProperties(userRole: string): boolean {
  return isAdminRole(userRole) || isManagerRole(userRole);
}

export function canAccessTenantFeatures(userRole: string): boolean {
  return (
    isAdminRole(userRole) || isManagerRole(userRole) || isTenantRole(userRole)
  );
}

export function canManageUsers(userRole: string): boolean {
  return isAdminRole(userRole);
}
