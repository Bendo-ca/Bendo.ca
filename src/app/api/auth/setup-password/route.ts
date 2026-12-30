/**
 * Bendo - Password Setup API
 * Handle tenant password setup from invitation tokens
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
import { emailService } from "@/lib/email-service";
import { z } from "zod";
import {
  ipBasedKeyGenerator,
  rateLimitConfigs,
  withRateLimit,
} from "@/lib/rate-limit";
import { UserRole } from "@/types";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  setUserPassword,
} from "@/lib/auth-credentials";
import { ObjectId } from "mongodb";
import connectDB from "@/lib/mongodb";
import { User } from "@/models";
import { getAuthUserByEmail, upsertAuthUser } from "@/lib/auth-sql";
import { linkPartyToUser } from "@/lib/portal/server";

// Password setup validation schema
const passwordSetupSchema = z
  .object({
    token: z.string().min(1, "Token is required"),
    password: z
      .string()
      .min(
        PASSWORD_MIN_LENGTH,
        `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`
      )
      .max(
        PASSWORD_MAX_LENGTH,
        `Password cannot exceed ${PASSWORD_MAX_LENGTH} characters`
      ),
    confirmPassword: z.string().min(1, "Password confirmation is required"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

// ============================================================================
// POST /api/auth/setup-password - Set up password from invitation token
// ============================================================================
// IP-limited for the same reason as reset-password: the invitation token is
// the only credential this anonymous endpoint asks for.
async function handleSetupPassword(request: NextRequest) {
  try {
    // Parse request body
    const { success, data: body, error } = await parseRequestBody(request);
    if (!success) {
      return createErrorResponse(error!, 400);
    }

    // Validate request data
    const validation = passwordSetupSchema.safeParse(body);
    if (!validation.success) {
      const errors = validation.error.errors.map((err) => err.message);
      return createErrorResponse(errors.join(", "), 400);
    }

    const { token, password } = validation.data;

    // Validate invitation token
    const tokenResult = await validateInvitationToken(
      token,
      "tenant_invitation"
    );
    if (!tokenResult.success || !tokenResult.invitation) {
      return createErrorResponse("Invalid or expired invitation token", 400);
    }

    const invitation = tokenResult.invitation;

    // Check if user already exists
    await connectDB();
    const [existingUser, existingProfile] = await Promise.all([
      getAuthUserByEmail(invitation.email),
      User.findOne({ email: invitation.email }).select("_id").lean(),
    ]);

    if (existingUser || existingProfile) {
      return createErrorResponse(
        "An account with this email already exists",
        409
      );
    }

    const userId = new ObjectId().toString();
    const tenantData = invitation.tenantData!;

    // Le profil MongoDB est celui que lit tout le reste de l'application (baux, liste des locataires,
    // tableaux de bord, cloisonnement par propriétaire) ; la copie MySQL ne sert qu'à la connexion.
    // Sans lui, le propriétaire ne pouvait ni établir de bail pour ce locataire ni le voir dans sa liste.
    // `createdBy` rattache d'emblée le locataire au propriétaire qui l'a invité.
    await new User({
      _id: userId,
      firstName: tenantData.firstName,
      lastName: tenantData.lastName,
      email: invitation.email,
      phone: tenantData.phone,
      avatar: tenantData.avatar ?? null,
      role: UserRole.TENANT,
      tenantStatus: "approved",
      isActive: true,
      emailVerified: new Date(),
      createdBy: invitation.invitedBy,
    }).save();

    await upsertAuthUser({
      id: userId,
      name: `${tenantData.firstName} ${tenantData.lastName}`.trim(),
      email: invitation.email,
      emailVerifiedFlag: true,
      avatar: tenantData.avatar ?? null,
      role: UserRole.TENANT,
      isActive: true,
      isLocked: false,
      tenantStatus: "approved",
      firstName: tenantData.firstName,
      lastName: tenantData.lastName,
      phone: tenantData.phone,
      bio: null,
      location: null,
      city: null,
      website: null,
      address: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // The credential lives on the Better Auth account record, not the user.
    await setUserPassword(userId, password, { revokeSessions: false });

    // Mark invitation token as used
    await markTokenAsUsed(token);

    // Invitation d'un occupant d'un secteur (résident, étudiant, client…) : le nouveau compte est rattaché à sa fiche.
    // Le rattachement ne remplace jamais un compte déjà relié ; un échec ici n'empêche pas la création du compte.
    if (invitation.sectorParty?.partyId && invitation.sectorParty.organizationId) {
      try {
        const linked = await linkPartyToUser({
          organizationId: String(invitation.sectorParty.organizationId),
          partyId: String(invitation.sectorParty.partyId),
          userId,
          email: invitation.email,
        });
        if (!linked.ok) console.error("Occupant link failed after account creation:", linked.error);
      } catch (error) {
        console.error("Occupant link failed after account creation:", error);
      }
    }

    // Send account activation confirmation email
    const userName = `${tenantData.firstName} ${tenantData.lastName}`;
    // The account is already active; a mail outage must not report a failure.
    await emailService
      .sendAccountActivated(invitation.email, userName)
      .catch((error) => console.error("Activation email failed:", error));

    // Remove password from response
    return createSuccessResponse(
      {
        user: {
          _id: userId,
          firstName: tenantData.firstName,
          lastName: tenantData.lastName,
          email: invitation.email,
          role: UserRole.TENANT,
          phone: tenantData.phone,
          avatar: tenantData.avatar,
          isActive: true,
          emailVerified: new Date(),
          tenantStatus: "approved",
        },
        message: "Account created successfully",
      },
      "Password setup completed successfully"
    );
  } catch (error) {
    return handleApiError(error);
  }
}

// ============================================================================
// GET /api/auth/setup-password - Validate invitation token
// ============================================================================
export const POST = withRateLimit(
  {
    windowMs: 60 * 60 * 1000,
    maxRequests: 10,
    keyGenerator: ipBasedKeyGenerator,
  },
  handleSetupPassword
);

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get("token");

    if (!token) {
      return createErrorResponse("Token is required", 400);
    }

    // Validate invitation token
    const tokenResult = await validateInvitationToken(
      token,
      "tenant_invitation"
    );
    if (!tokenResult.success || !tokenResult.invitation) {
      return createErrorResponse("Invalid or expired invitation token", 400);
    }

    const invitation = tokenResult.invitation;
    const tenantData = invitation.tenantData!;

    // Check if user already exists
    const existingUser = await getAuthUserByEmail(invitation.email);

    if (existingUser) {
      return createErrorResponse(
        "An account with this email already exists",
        409
      );
    }

    return createSuccessResponse(
      {
        valid: true,
        email: invitation.email,
        tenantName: `${tenantData.firstName} ${tenantData.lastName}`,
        expiresAt: invitation.expiresAt,
      },
      "Token is valid"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
