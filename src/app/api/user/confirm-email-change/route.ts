/**
 * PropertyPro - Confirm Email Change API
 * Public endpoint reached from the verification link sent to the new address.
 * The secure token authorizes the change, so no session is required.
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import {
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  parseRequestBody,
} from "@/lib/api-utils";
import {
  validateInvitationToken,
  markTokenAsUsed,
} from "@/lib/invitation-utils";
import { z } from "zod";
import { getAuthUserByEmail, getAuthUserById, upsertAuthUser } from "@/lib/auth-sql";

const confirmSchema = z.object({
  token: z.string().min(1, "Token is required"),
});

// ============================================================================
// GET /api/user/confirm-email-change - Validate token
// ============================================================================
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get("token");

    if (!token) {
      return createErrorResponse("Token is required", 400);
    }

    const result = await validateInvitationToken(token, "email_change");
    if (!result.success || !result.invitation) {
      return createErrorResponse("Invalid or expired token", 400);
    }

    return createSuccessResponse(
      {
        valid: true,
        newEmail: result.invitation.newEmail,
        expiresAt: result.invitation.expiresAt,
      },
      "Token is valid"
    );
  } catch (error) {
    return handleApiError(error);
  }
}

// ============================================================================
// POST /api/user/confirm-email-change - Apply the email change
// ============================================================================
export async function POST(request: NextRequest) {
  try {
    const { success, data: body, error } = await parseRequestBody(request);
    if (!success) {
      return createErrorResponse(error!, 400);
    }

    const validation = confirmSchema.safeParse(body);
    if (!validation.success) {
      return createErrorResponse(
        validation.error.errors.map((e) => e.message).join(", "),
        400
      );
    }

    const { token } = validation.data;

    const result = await validateInvitationToken(token, "email_change");
    if (!result.success || !result.invitation) {
      return createErrorResponse("Invalid or expired token", 400);
    }

    const { userId, newEmail } = result.invitation;

    const user = await getAuthUserById(String(userId));
    if (!user) {
      return createErrorResponse("User not found", 404);
    }
    if (!Boolean(user.isActive ?? true)) {
      return createErrorResponse("Account is deactivated", 403);
    }

    // Re-check uniqueness in case the address was taken after the request.
    const existing = await getAuthUserByEmail(newEmail!.toLowerCase());
    if (existing) {
      return createErrorResponse("Email already in use", 409);
    }

    await upsertAuthUser({
      ...user,
      email: newEmail!.toLowerCase(),
      emailVerifiedFlag: true,
      updatedAt: new Date(),
    });

    await markTokenAsUsed(token);

    return createSuccessResponse(
      { message: "Email updated successfully", email: user.email },
      "Your email address has been updated"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
