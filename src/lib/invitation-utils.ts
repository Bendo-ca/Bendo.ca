/**
 * PropertyPro - Invitation Utilities
 * Utility functions for managing password reset tokens
 */

import crypto from "crypto";
import mongoose from "mongoose";
import InvitationToken, { IInvitationToken } from "@/models/InvitationToken";
import connectDB from "@/lib/mongodb";
import { emailService } from "@/lib/email-service";
import { mysqlQuery, mysqlExecute } from "@/lib/auth-sql";

// Generate secure random token
export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

// Create password reset token
export async function createPasswordResetToken(
  userId: string,
  email: string
): Promise<{ success: boolean; token?: string; error?: string }> {
  try {
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      await mysqlExecute(
        "DELETE FROM invitation_tokens WHERE userId = ? AND type = 'password_reset'",
        [userId]
      );
      const token = generateSecureToken();
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      const id = crypto.randomUUID();
      await mysqlExecute(
        "INSERT INTO invitation_tokens (id, email, token, type, userId, invitedBy, expiresAt, isUsed) VALUES (?, ?, ?, 'password_reset', ?, ?, ?, 0)",
        [id, email.toLowerCase(), token, userId, userId, expiresAt]
      );
      return { success: true, token };
    }

    // Remove any existing password reset tokens for this user
    await InvitationToken.deleteMany({
      userId,
      type: "password_reset",
    });

    // Generate secure token
    const token = generateSecureToken();

    // Create password reset token (expires in 1 hour)
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    const resetToken = new InvitationToken({
      email: email.toLowerCase(),
      token,
      type: "password_reset",
      userId,
      invitedBy: userId, // Self-initiated
      expiresAt,
      isUsed: false,
    });

    await resetToken.save();

    return {
      success: true,
      token,
    };
  } catch (error) {
    console.error("Error creating password reset token:", error);
    return {
      success: false,
      error: "Failed to create password reset token",
    };
  }
}

// Send password reset email
export async function sendPasswordResetEmail(
  token: string,
  userName: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      const rows = await mysqlQuery<any[]>(
        "SELECT * FROM invitation_tokens WHERE token = ? AND type = 'password_reset' AND isUsed = 0 AND expiresAt > NOW() LIMIT 1",
        [token]
      );
      if (!rows.length) {
        return { success: false, error: "Invalid or expired reset token" };
      }
      const emailSent = await emailService.sendPasswordReset(
        rows[0].email,
        userName,
        token
      );
      if (!emailSent) {
        return { success: false, error: "Failed to send password reset email" };
      }
      return { success: true };
    }

    // Find the reset token
    const resetToken = await InvitationToken.findOne({
      token,
      type: "password_reset",
      isUsed: false,
      expiresAt: { $gt: new Date() },
    });

    if (!resetToken) {
      return {
        success: false,
        error: "Invalid or expired reset token",
      };
    }

    // Send password reset email
    const emailSent = await emailService.sendPasswordReset(
      resetToken.email,
      userName,
      token
    );

    if (!emailSent) {
      return {
        success: false,
        error: "Failed to send password reset email",
      };
    }

    return {
      success: true,
    };
  } catch (error) {
    console.error("Error sending password reset email:", error);
    return {
      success: false,
      error: "Failed to send password reset email",
    };
  }
}

// Create email change verification token
export async function createEmailChangeToken(
  userId: string,
  newEmail: string
): Promise<{ success: boolean; token?: string; error?: string }> {
  try {
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      await mysqlExecute(
        "DELETE FROM invitation_tokens WHERE userId = ? AND type = 'email_change'",
        [userId]
      );
      const token = generateSecureToken();
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      const id = crypto.randomUUID();
      await mysqlExecute(
        "INSERT INTO invitation_tokens (id, email, token, type, userId, invitedBy, newEmail, expiresAt, isUsed) VALUES (?, ?, ?, 'email_change', ?, ?, ?, ?, 0)",
        [id, newEmail.toLowerCase(), token, userId, userId, newEmail.toLowerCase(), expiresAt]
      );
      return { success: true, token };
    }

    // Remove any existing email change tokens for this user
    await InvitationToken.deleteMany({
      userId,
      type: "email_change",
    });

    const token = generateSecureToken();

    // Email change token expires in 1 hour
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    const changeToken = new InvitationToken({
      email: newEmail.toLowerCase(), // The address that receives the verification link
      newEmail: newEmail.toLowerCase(),
      token,
      type: "email_change",
      userId,
      invitedBy: userId, // Self-initiated
      expiresAt,
      isUsed: false,
    });

    await changeToken.save();

    return {
      success: true,
      token,
    };
  } catch (error) {
    console.error("Error creating email change token:", error);
    return {
      success: false,
      error: "Failed to create email change token",
    };
  }
}

// Send email change verification to the NEW address
export async function sendEmailChangeVerification(
  token: string,
  userName: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      const rows = await mysqlQuery<any[]>(
        "SELECT * FROM invitation_tokens WHERE token = ? AND type = 'email_change' AND isUsed = 0 AND expiresAt > NOW() LIMIT 1",
        [token]
      );
      if (!rows.length) {
        return { success: false, error: "Invalid or expired email change token" };
      }
      const emailSent = await emailService.sendEmailChangeVerification(
        rows[0].newEmail || rows[0].email,
        userName,
        token
      );
      if (!emailSent) {
        return { success: false, error: "Failed to send verification email" };
      }
      return { success: true };
    }

    const changeToken = await InvitationToken.findOne({
      token,
      type: "email_change",
      isUsed: false,
      expiresAt: { $gt: new Date() },
    });

    if (!changeToken) {
      return {
        success: false,
        error: "Invalid or expired email change token",
      };
    }

    const emailSent = await emailService.sendEmailChangeVerification(
      changeToken.newEmail!,
      userName,
      token
    );

    if (!emailSent) {
      return {
        success: false,
        error: "Failed to send verification email",
      };
    }

    return { success: true };
  } catch (error) {
    console.error("Error sending email change verification:", error);
    return {
      success: false,
      error: "Failed to send verification email",
    };
  }
}

// Create email verification token (verifies the user's CURRENT email)
export async function createEmailVerificationToken(
  userId: string,
  email: string
): Promise<{ success: boolean; token?: string; error?: string }> {
  try {
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      await mysqlExecute(
        "DELETE FROM invitation_tokens WHERE userId = ? AND type = 'email_verification'",
        [userId]
      );
      const token = generateSecureToken();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const id = crypto.randomUUID();
      await mysqlExecute(
        "INSERT INTO invitation_tokens (id, email, token, type, userId, invitedBy, expiresAt, isUsed) VALUES (?, ?, ?, 'email_verification', ?, ?, ?, 0)",
        [id, email.toLowerCase(), token, userId, userId, expiresAt]
      );
      return { success: true, token };
    }

    // Remove any existing verification tokens for this user
    await InvitationToken.deleteMany({
      userId,
      type: "email_verification",
    });

    const token = generateSecureToken();

    // Verification token expires in 24 hours
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const verificationToken = new InvitationToken({
      email: email.toLowerCase(),
      token,
      type: "email_verification",
      userId,
      invitedBy: userId, // Self-initiated
      expiresAt,
      isUsed: false,
    });

    await verificationToken.save();

    return { success: true, token };
  } catch (error) {
    console.error("Error creating email verification token:", error);
    return {
      success: false,
      error: "Failed to create email verification token",
    };
  }
}

// Send the verification link to the user's current email
export async function sendEmailVerificationLink(
  token: string,
  userName: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      const rows = await mysqlQuery<any[]>(
        "SELECT * FROM invitation_tokens WHERE token = ? AND type = 'email_verification' AND isUsed = 0 AND expiresAt > NOW() LIMIT 1",
        [token]
      );
      if (!rows.length) {
        return { success: false, error: "Invalid or expired verification token" };
      }
      const emailSent = await emailService.sendEmailVerification(
        rows[0].email,
        userName,
        token
      );
      if (!emailSent) {
        return { success: false, error: "Failed to send verification email" };
      }
      return { success: true };
    }

    const verificationToken = await InvitationToken.findOne({
      token,
      type: "email_verification",
      isUsed: false,
      expiresAt: { $gt: new Date() },
    });

    if (!verificationToken) {
      return {
        success: false,
        error: "Invalid or expired verification token",
      };
    }

    const emailSent = await emailService.sendEmailVerification(
      verificationToken.email,
      userName,
      token
    );

    if (!emailSent) {
      return {
        success: false,
        error: "Failed to send verification email",
      };
    }

    return { success: true };
  } catch (error) {
    console.error("Error sending email verification:", error);
    return {
      success: false,
      error: "Failed to send verification email",
    };
  }
}

// Create a tenant invitation token (24h) carrying the pre-filled tenant data.
// The invited person completes signup at /auth/setup-password, which consumes
// this token and creates their tenant account.
export async function createTenantInvitation(
  email: string,
  tenantData: {
    firstName: string;
    lastName: string;
    phone?: string;
  },
  invitedByUserId: string
): Promise<{ success: boolean; token?: string; error?: string }> {
  try {
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      await mysqlExecute(
        "DELETE FROM invitation_tokens WHERE email = ? AND type = 'tenant_invitation'",
        [email.toLowerCase()]
      );
      const token = generateSecureToken();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
      const id = crypto.randomUUID();
      await mysqlExecute(
        "INSERT INTO invitation_tokens (id, email, token, type, userId, invitedBy, tenantDataJson, expiresAt, isUsed) VALUES (?, ?, ?, 'tenant_invitation', NULL, ?, ?, ?, 0)",
        [id, email.toLowerCase(), token, invitedByUserId, JSON.stringify(tenantData), expiresAt]
      );
      return { success: true, token };
    }

    // Replace any pending invitation for this email so only one link is live.
    await InvitationToken.deleteMany({
      email: email.toLowerCase(),
      type: "tenant_invitation",
    });

    const token = generateSecureToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const invitation = new InvitationToken({
      email: email.toLowerCase(),
      token,
      type: "tenant_invitation",
      tenantData,
      invitedBy: invitedByUserId, // cast to ObjectId by the schema
      expiresAt,
      isUsed: false,
    });

    await invitation.save();

    return { success: true, token };
  } catch (error) {
    console.error("Error creating tenant invitation:", error);
    return { success: false, error: "Failed to create tenant invitation" };
  }
}

// Validate and get invitation token
export async function validateInvitationToken(
  token: string,
  type?:
    | "tenant_invitation"
    | "password_reset"
    | "email_change"
    | "email_verification"
): Promise<{
  success: boolean;
  invitation?: IInvitationToken;
  error?: string;
}> {
  try {
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      let query = "SELECT * FROM invitation_tokens WHERE token = ? AND isUsed = 0 AND expiresAt > NOW()";
      const params: any[] = [token];
      if (type) {
        query += " AND type = ?";
        params.push(type);
      }
      query += " LIMIT 1";
      const rows = await mysqlQuery<any[]>(query, params);
      if (!rows.length) {
        return {
          success: false,
          error: "Invalid or expired token",
        };
      }
      const row = rows[0];
      let tenantData: any = undefined;
      if (row.tenantDataJson) {
        try {
          tenantData = JSON.parse(row.tenantDataJson);
        } catch {}
      }
      return {
        success: true,
        invitation: {
          ...row,
          tenantData,
          markAsUsed: async () => {
            await mysqlExecute("UPDATE invitation_tokens SET isUsed = 1, usedAt = NOW() WHERE id = ?", [row.id]);
          },
        } as any,
      };
    }

    const invitation = await InvitationToken.findValidToken(token, type);

    if (!invitation) {
      return {
        success: false,
        error: "Invalid or expired token",
      };
    }

    return {
      success: true,
      invitation,
    };
  } catch (error) {
    console.error("Error validating invitation token:", error);
    return {
      success: false,
      error: "Failed to validate token",
    };
  }
}

// Mark invitation token as used
export async function markTokenAsUsed(
  token: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await connectDB();

    if (mongoose.connection.readyState !== 1) {
      await mysqlExecute("UPDATE invitation_tokens SET isUsed = 1, usedAt = NOW() WHERE token = ?", [token]);
      return { success: true };
    }

    const invitation = await InvitationToken.findOne({
      token,
      isUsed: false,
      expiresAt: { $gt: new Date() },
    });

    if (!invitation) {
      return {
        success: false,
        error: "Invalid or expired token",
      };
    }

    await invitation.markAsUsed();

    return {
      success: true,
    };
  } catch (error) {
    console.error("Error marking token as used:", error);
    return {
      success: false,
      error: "Failed to mark token as used",
    };
  }
}

// Cleanup expired tokens (can be called periodically)
export async function cleanupExpiredTokens(): Promise<void> {
  try {
    await connectDB();
    if (mongoose.connection.readyState !== 1) {
      await mysqlExecute("DELETE FROM invitation_tokens WHERE expiresAt < NOW() OR isUsed = 1");
      return;
    }
    await InvitationToken.cleanupExpired();
  } catch (error) {
    console.error("Error cleaning up expired tokens:", error);
  }
}
