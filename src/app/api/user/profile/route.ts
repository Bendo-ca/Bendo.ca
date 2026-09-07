/**
 * PropertyPro - User Profile API Routes
 * CRUD operations for user profile management
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { User } from "@/models";
import {
  withPermissionAndDB,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  parseRequestBody,
  isValidObjectId,
} from "@/lib/api-utils";
import { userSchema } from "@/lib/validations";

// Keep self-service profile updates deliberately narrow. Account identifiers,
// roles, permissions, tenant workflow fields, and screening data all have
// dedicated privileged workflows and must never be mass-assigned here.
const profileUpdateSchema = userSchema
  .pick({
    firstName: true,
    lastName: true,
    phone: true,
    avatar: true,
    bio: true,
    location: true,
    city: true,
    website: true,
    address: true,
  })
  .partial()
  .strict();

// ============================================================================
// GET /api/user/profile - Get current user profile
// ============================================================================
export const GET = withPermissionAndDB("profile_management")(async (user: any) => {
  try {
    const userId = String(user?.id || "");
    const userEmail = String(user?.email || "").trim().toLowerCase();

    const mongoose = (await import("mongoose")).default;
    if (mongoose.connection.readyState !== 1) {
      const { mysqlQuery } = await import("@/lib/mysql");
      const rows = await mysqlQuery<any[]>(
        "SELECT id, email, firstName, lastName, name, role, phone, avatar, bio, location, city, website, address, kycJson, createdAt, updatedAt FROM users WHERE id = ? OR email = ?",
        [userId, userEmail]
      );
      if (!rows || rows.length === 0) {
        return createErrorResponse("User not found", 404);
      }
      const u = rows[0];
      const appRows = await mysqlQuery<any[]>(
        "SELECT monthlyIncome, employer, jobTitle, detailsJson FROM applications WHERE applicantId = ? OR applicantEmail = ? ORDER BY createdAt DESC LIMIT 1",
        [u.id, u.email]
      );
      return createSuccessResponse({
        user: { ...u, _id: u.id, latestApplication: appRows?.[0] || null },
        message: "Profile retrieved successfully",
      });
    }

    let currentUser = null;

    if (userId && isValidObjectId(userId)) {
      currentUser = await User.findById(userId).select("-password");
    }

    if (!currentUser && userEmail) {
      currentUser = await User.findOne({ email: userEmail }).select(
        "-password"
      );
    }

    if (!currentUser) {
      return createErrorResponse("User not found", 404);
    }

    return createSuccessResponse({
      user: currentUser,
      message: "Profile retrieved successfully",
    });
  } catch (error) {
    console.error("Get profile error:", error);
    return handleApiError(error);
  }
});

// ============================================================================
// PUT /api/user/profile - Update user profile
// ============================================================================
export const PUT = withPermissionAndDB("profile_management")(
  async (user: any, request: NextRequest) => {
    try {
      const { success, data: body, error } = await parseRequestBody(request);
      if (!success) {
        return createErrorResponse(error!, 400);
      }

      // Validate the request body
      const validation = profileUpdateSchema.safeParse(body);
      if (!validation.success) {
        const errors = validation.error.errors.map((e) => e.message).join(", ");
        return createErrorResponse(`Validation failed: ${errors}`, 400);
      }

      const updateData = { ...validation.data };
      const userId = String(user?.id || "");
      const userEmail = String(user?.email || "").trim().toLowerCase();

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/mysql");
        const now = new Date();
        await mysqlQuery(
          `UPDATE users SET firstName = COALESCE(?, firstName), lastName = COALESCE(?, lastName),
           phone = COALESCE(?, phone), avatar = COALESCE(?, avatar), bio = COALESCE(?, bio),
           location = COALESCE(?, location), city = COALESCE(?, city), website = COALESCE(?, website),
           address = COALESCE(?, address), updatedAt = ? WHERE id = ? OR email = ?`,
          [
            updateData.firstName ?? null,
            updateData.lastName ?? null,
            updateData.phone ?? null,
            updateData.avatar ?? null,
            updateData.bio ?? null,
            updateData.location ?? null,
            updateData.city ?? null,
            updateData.website ?? null,
            updateData.address ?? null,
            now,
            userId,
            userEmail,
          ]
        );
        const rows = await mysqlQuery<any[]>(
          "SELECT id, email, firstName, lastName, name, role, phone, avatar, bio, location, city, website, address, createdAt, updatedAt FROM users WHERE id = ? OR email = ?",
          [userId, userEmail]
        );
        return createSuccessResponse({
          user: { ...(rows?.[0] || {}), _id: rows?.[0]?.id },
          message: "Profile updated successfully",
        });
      }

      let currentUser = null;

      if (userId && isValidObjectId(userId)) {
        currentUser = await User.findById(userId).select("email");
      }

      if (!currentUser && userEmail) {
        currentUser = await User.findOne({ email: userEmail }).select("email");
      }

      if (!currentUser) {
        return createErrorResponse("User not found", 404);
      }

      // Update user profile
      const updatedUser = await User.findByIdAndUpdate(currentUser._id, updateData, {
        new: true,
        runValidators: true,
      }).select("-password");

      if (!updatedUser) {
        return createErrorResponse("User not found", 404);
      }

      return createSuccessResponse({
        user: updatedUser,
        message: "Profile updated successfully",
      });
    } catch (error) {
      return handleApiError(error);
    }
  }
);
