/**
 * Bendo - Create Admin Setup API
 * One-time setup endpoint to create initial super admin user
 */

import { NextRequest } from "next/server";
import { UserRole } from "@/types";
import { createSuccessResponse, createErrorResponse } from "@/lib/api-utils";
import { anyAdminExists } from "@/lib/admin-safety";
import {
  setUserPassword,
  validatePasswordStrength,
} from "@/lib/auth-credentials";
import connectDB from "@/lib/mongodb";
import { User } from "@/models";
import { removeSqlUser } from "@/lib/user-sync";
import { ObjectId } from "mongodb";
import { getAuthUserByEmail, upsertAuthUser } from "@/lib/auth-sql";

export async function POST(request: NextRequest) {
  try {
    // This bootstrap endpoint is unauthenticated, so it is gated by a shared
    // secret that must be configured out-of-band (SETUP_SECRET). When the secret
    // is not configured, the endpoint is disabled entirely.
    const configuredSecret = process.env.SETUP_SECRET;
    if (!configuredSecret) {
      return createErrorResponse("Setup endpoint is disabled", 403);
    }
    const providedSecret = request.headers.get("x-setup-secret") ?? "";
    if (providedSecret !== configuredSecret) {
      return createErrorResponse("Invalid setup secret", 401);
    }

    if (await anyAdminExists()) {
      return createErrorResponse("Super admin already exists", 400);
    }

    const body = await request.json();

    if (!body.email || !body.password || !body.firstName || !body.lastName) {
      return createErrorResponse("Missing required fields", 400);
    }

    const weakness = validatePasswordStrength(body.password);
    if (weakness) {
      return createErrorResponse(weakness, 400);
    }

    const existingUser = await getAuthUserByEmail(body.email);
    if (existingUser) {
      return createErrorResponse("User with this email already exists", 400);
    }

    const userId = new ObjectId().toString();
    await upsertAuthUser({
      id: userId,
      name: `${body.firstName} ${body.lastName}`.trim(),
      email: body.email,
      emailVerifiedFlag: true,
      avatar: null,
      role: UserRole.ADMIN,
      isActive: true,
      isLocked: false,
      tenantStatus: null,
      firstName: body.firstName,
      lastName: body.lastName,
      phone: body.phone || null,
      bio: null,
      location: null,
      city: null,
      website: null,
      address: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    try {
      await setUserPassword(userId, body.password, { revokeSessions: false });

      // The application reads profiles from MongoDB: without this document the
      // administrator can sign in but cannot own a property or open a profile.
      await connectDB();
      await User.create({
        _id: userId,
        firstName: body.firstName,
        lastName: body.lastName,
        email: body.email,
        phone: body.phone || undefined,
        role: UserRole.ADMIN,
        isActive: true,
        emailVerified: new Date(),
      });
    } catch (error) {
      // Leave nothing half-created so the request can simply be retried.
      await removeSqlUser(userId);
      throw error;
    }

    return createSuccessResponse(
      {
        data: {
          _id: userId,
          firstName: body.firstName,
          lastName: body.lastName,
          email: body.email,
          role: UserRole.ADMIN,
          phone: body.phone || undefined,
          isActive: true,
          emailVerified: new Date(),
        },
      },
      "Super admin created successfully"
    );
  } catch (error) {
    console.error("Error creating super admin:", error);
    return createErrorResponse("Failed to create super admin", 500);
  }
}
