/**
 * Bendo - Approval queue (administrators)
 *
 * What is waiting for an administrator: owner accounts that cannot sign in yet
 * and properties that are not public yet. Backs the "Approvals" dashboard page
 * and the sidebar badge.
 */

export const dynamic = "force-dynamic";

import { Property, User } from "@/models";
import { UserRole } from "@/types";
import {
  createSuccessResponse,
  handleApiError,
  withRoleAndDB,
} from "@/lib/api-utils";

export const GET = withRoleAndDB(UserRole.ADMIN)(async () => {
  try {
    const [accounts, properties] = await Promise.all([
      User.find({ approvalStatus: "pending", deletedAt: null })
        .select("firstName lastName email phone role createdAt")
        .sort({ createdAt: 1 })
        .lean(),
      Property.find({ approvalStatus: "pending", deletedAt: null })
        .select("name type description address units images amenities ownerId createdAt")
        .populate("ownerId", "firstName lastName email")
        .sort({ createdAt: 1 })
        .lean(),
    ]);

    return createSuccessResponse(
      {
        accounts,
        properties,
        counts: {
          accounts: accounts.length,
          properties: properties.length,
          total: accounts.length + properties.length,
        },
      },
      "Pending approvals retrieved successfully",
    );
  } catch (error) {
    return handleApiError(error);
  }
});
