/**
 * PropertyPro - Properties API Routes
 * CRUD operations for property management
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Property } from "@/models";
import { UserRole, PropertyStatus, LeaseStatus } from "@/types";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withPermissionAndDB,
  parsePaginationParams,
  paginateQuery,
  parseRequestBody,
} from "@/lib/api-utils";
import {
  propertyCreateSchema,
  propertyQuerySchema,
  validateSchema,
} from "@/lib/validations";
import { calculatePropertyStatusFromUnits } from "@/utils/property-status-calculator";
import {
  getReservedUnitKeys,
  getUnitReservationPeriods,
  unitReservationKey,
} from "@/lib/leases/unit-availability";
import { isEnabledType } from "@/lib/properties/property-config";
import { getPropertyConfig } from "@/lib/services/property-config.service";
import mongoose from "mongoose";

// ============================================================================
// GET /api/properties - Get all properties with pagination and filtering
// ============================================================================

export const GET = withPermissionAndDB("property_view")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const { searchParams } = new URL(request.url);
      const paginationParams = parsePaginationParams(searchParams);

      // Parse filter parameters
      const filterParams = {
        ...paginationParams,
        type: searchParams.get("type") || undefined,
        status: searchParams.get("status") || undefined,
        minRent: searchParams.get("minRent")
          ? parseFloat(searchParams.get("minRent")!)
          : undefined,
        maxRent: searchParams.get("maxRent")
          ? parseFloat(searchParams.get("maxRent")!)
          : undefined,
        bedrooms: searchParams.get("bedrooms")
          ? parseInt(searchParams.get("bedrooms")!)
          : undefined,
        bathrooms: searchParams.get("bathrooms")
          ? parseInt(searchParams.get("bathrooms")!)
          : undefined,
        city: searchParams.get("city") || undefined,
        state: searchParams.get("state") || undefined,
        unitType: searchParams.get("unitType") || undefined,
        isMultiUnit:
          searchParams.get("isMultiUnit") === "true"
            ? true
            : searchParams.get("isMultiUnit") === "false"
            ? false
            : undefined,
        features: searchParams.get("features") || undefined,
        amenities: searchParams.get("amenities") || undefined,
        hasAvailableUnits: searchParams.get("hasAvailableUnits") === "true",
      };

      // Validate filter parameters
      const validation = validateSchema(propertyQuerySchema, filterParams);
      if (!validation.success) {
        return createErrorResponse(validation.errors.join(", "), 400);
      }

      const filters = validation.data;

      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/mysql");
        const rows = await mysqlQuery<any[]>(
          "SELECT * FROM properties ORDER BY createdAt DESC"
        );
        const properties = (rows || []).map((row) => {
          let details: any = {};
          try {
            details = JSON.parse(row.detailsJson || "{}");
          } catch (e) {}
          const rawUnits = details.units || [];
          const status = (row.status || "available").toLowerCase();
          const images = (details.images?.length
            ? details.images
            : row.image
              ? [row.image]
              : details.image
                ? [details.image]
                : []).filter(Boolean);

          const units = rawUnits.map((u: any, idx: number) => ({
            ...u,
            id: u.id || u._id || `${row.id}-${u.unitNumber || idx + 1}`,
            status: (u.status || "available").toLowerCase(),
            images: (u.images?.length ? u.images : images).filter(Boolean),
          }));

          return {
            id: row.id,
            _id: row.id,
            name: row.name,
            type: (row.type || details.type || "apartment").toLowerCase(),
            description: row.description || details.description || "",
            address:
              typeof details.address === "object" && details.address !== null
                ? details.address
                : {
                    street: row.address,
                    city: row.city,
                    state: row.state,
                    postalCode: row.postalCode,
                    country: row.country,
                  },
            city: row.city,
            status,
            approvalStatus: row.approvalStatus || details.approvalStatus || "PENDING",
            rejectionReason: row.rejectionReason || details.rejectionReason || null,
            ownerId: row.ownerId,
            images,
            amenities: details.amenities || [],
            totalUnits: units.length || 1,
            isMultiUnit: details.isMultiUnit ?? (units.length > 1),
            units,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          };
        });

        return createSuccessResponse(
          properties,
          "Properties retrieved successfully",
          {
            page: 1,
            limit: properties.length,
            total: properties.length,
            totalPages: 1,
          }
        );
      }

      // Build query based on user role and filters
      let query: any = {
        deletedAt: null, // Exclude soft-deleted properties
      };

      // Single company architecture - Admin and Manager see all properties
      // No role-based filtering needed for company staff

      // Apply filters
      if (filters.type) query.type = filters.type;
      if (filters.status) query.status = filters.status;
      // Unit-level filters must all match the SAME unit via $elemMatch.
      // Dotted-path conditions on an embedded array let each condition be
      // satisfied by a DIFFERENT unit (e.g. rent 2000-3000 matched a property
      // whose units are 1000 and 5000), and zero values (studio bedrooms=0)
      // were skipped by truthiness checks.
      const unitConditions: Record<string, any> = {};
      if (filters.minRent !== undefined || filters.maxRent !== undefined) {
        unitConditions.rentAmount = {};
        if (filters.minRent !== undefined)
          unitConditions.rentAmount.$gte = filters.minRent;
        if (filters.maxRent !== undefined)
          unitConditions.rentAmount.$lte = filters.maxRent;
      }
      if (filters.bedrooms !== undefined)
        unitConditions.bedrooms = filters.bedrooms;
      if (filters.bathrooms !== undefined)
        unitConditions.bathrooms = filters.bathrooms;
      if (filters.unitType) unitConditions.unitType = filters.unitType;
      if (Object.keys(unitConditions).length > 0) {
        query.units = { $elemMatch: unitConditions };
      }
      if (filters.city)
        query["address.city"] = { $regex: filters.city, $options: "i" };
      if (filters.state)
        query["address.state"] = { $regex: filters.state, $options: "i" };
      if (filters.isMultiUnit !== undefined)
        query.isMultiUnit = filters.isMultiUnit;
      // Note: features field has been removed from Property model
      // Property-level features should be handled through amenities
      if (filters.amenities) {
        const amenityArray = filters.amenities.split(",").map((a) => a.trim());
        query["amenities.name"] = { $in: amenityArray };
      }
      // Filter for properties with available units
      if (filters.hasAvailableUnits) {
        const candidates = await Property.find({
          ...query,
          "units.status": PropertyStatus.AVAILABLE,
        })
          .select("_id units._id units.status")
          .lean();
        const reserved = await getReservedUnitKeys(
          candidates.map((property) => property._id)
        );
        query._id = {
          $in: candidates
            .filter((property) =>
              (property.units ?? []).some(
                (unit) =>
                  unit.status === PropertyStatus.AVAILABLE &&
                  !reserved.has(unitReservationKey(property._id, unit._id))
              )
            )
            .map((property) => property._id),
        };
      }

      // For admin users, show non-deleted by default; include deleted when explicitly requested
      let result;
      if (user.isAdmin) {
        // Handle includeDeleted flag for admins
        const {
          page = 1,
          limit = 12,
          sortBy,
          sortOrder,
          search,
        } = filters;
        const includeDeleted = searchParams.get("includeDeleted") === "true";

        // Override the mongoose middleware by explicitly setting deletedAt in query
        if (includeDeleted) {
          // Include all properties (deleted and non-deleted)
          query.deletedAt = { $exists: true }; // This will include both null and non-null values
        } else {
          // Only non-deleted properties
          query.deletedAt = null;
        }

        // Add search functionality manually for admin
        if (search) {
          query.$or = [
            { name: { $regex: search, $options: "i" } },
            { description: { $regex: search, $options: "i" } },
          ];
        }

        // Calculate skip value
        const skip = (page - 1) * limit;

        // Build sort object
        const sort: any = {};
        if (sortBy) {
          sort[sortBy] = sortOrder === "asc" ? 1 : -1;
        } else {
          sort.createdAt = -1; // Default sort by creation date
        }

        // Use raw MongoDB collection to bypass Mongoose middleware completely
        const [data, total] = await Promise.all([
          Property.collection
            .find(query)
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .toArray(),
          Property.collection.countDocuments(query),
        ]);

        // Convert MongoDB documents to Mongoose documents
        const mongooseData = data.map((doc) => new Property(doc));

        const pagination = {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNext: page < Math.ceil(total / limit),
          hasPrev: page > 1,
        };

        result = { data: mongooseData, pagination };
      } else {
        // Use normal paginated query with soft delete filter for other users
        result = await paginateQuery(Property, query, filters);
      }

      // Populate owner and manager information
      const populatedData = (await Property.populate(result.data, [
        { path: "ownerId", select: "firstName lastName email" },
        { path: "managerId", select: "firstName lastName email" },
      ])) as unknown as any[];
      const reservationPeriods = await getUnitReservationPeriods(
        populatedData.map((property: any) => property._id)
      );

      // Convert to plain objects (units are already embedded in the property document)
      const propertiesWithUnits = populatedData.map((property: any) => {
        // Check if it's a Mongoose document with toObject method
        const propertyObj = property.toObject ? property.toObject() : property;

        // Derive property status from unit statuses whenever embedded units exist
        if (Array.isArray(propertyObj.units) && propertyObj.units.length > 0) {
          propertyObj.units = propertyObj.units.map((unit: any) => ({
            ...unit,
            isReserved: reservationPeriods.has(
              unitReservationKey(propertyObj._id, unit._id)
            ),
            reservationPeriods:
              reservationPeriods.get(
                unitReservationKey(propertyObj._id, unit._id)
              ) ?? [],
          }));
          const unitStatuses = propertyObj.units
            .map((unit: any) => unit?.status)
            .filter((status: any): status is PropertyStatus =>
              Object.values(PropertyStatus).includes(status)
            );

          if (unitStatuses.length > 0) {
            propertyObj.status = calculatePropertyStatusFromUnits(unitStatuses);
          }
        }

        // Units are already embedded in the property document
        // No need to fetch from separate collection
        return propertyObj;
      });

      return createSuccessResponse(
        propertiesWithUnits,
        "Properties retrieved successfully",
        result.pagination
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// POST /api/properties - Create a new property
// ============================================================================

export const POST = withPermissionAndDB("property_create")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const { success, data: body, error } = await parseRequestBody(request);
      if (!success) {
        return createErrorResponse(error!, 400);
      }

      // Validate request body
      const validation = validateSchema(propertyCreateSchema, body);
      if (!validation.success) {
        return createErrorResponse(validation.errors.join(", "), 400);
      }

      const propertyData = validation.data;

      // New documents may only use types the admin currently offers (see
      // Property Configuration settings). Legacy values on existing
      // documents are unaffected — this guards creation only.
      const propertyConfig = await getPropertyConfig();
      if (!isEnabledType(propertyConfig.propertyTypes, propertyData.type)) {
        return createErrorResponse(
          `Property type "${propertyData.type}" is not enabled. Enable it in Settings → Property Configuration or pick an offered type.`,
          400
        );
      }
      const disallowedUnit = (propertyData.units ?? []).find(
        (unit: any) => !isEnabledType(propertyConfig.unitTypes, unit.unitType)
      );
      if (disallowedUnit) {
        return createErrorResponse(
          `Unit type "${disallowedUnit.unitType}" is not enabled. Enable it in Settings → Property Configuration or pick an offered type.`,
          400
        );
      }

      const newPropertyData: any = {
        ...propertyData,
        units: (propertyData.units ?? []).map((unit: any) => {
          const { _id: _incomingId, ...safeUnit } = unit;
          return {
            ...safeUnit,
            // A new property has no lease capable of owning occupied state.
            status:
              safeUnit.status === PropertyStatus.OCCUPIED
                ? PropertyStatus.AVAILABLE
                : safeUnit.status,
          };
        }),
      };

      // Note: bedrooms, bathrooms, squareFootage, rentAmount, securityDeposit
      // are now stored only at the unit level - no property root level fields needed

      // Single company architecture - Admin and Manager can create properties
      // Set default owner to the creating user if not specified
      newPropertyData.ownerId = propertyData.ownerId || user.id;

      // Managers can optionally assign themselves as manager
      if (user.isManager && propertyData.managerId) {
        newPropertyData.managerId = propertyData.managerId;
      } else if (user.isManager) {
        newPropertyData.managerId = user.id;
      }

      // Admins can assign any manager
      if (user.isAdmin && propertyData.managerId) {
        newPropertyData.managerId = propertyData.managerId;
      }

      // Unified approach: units are embedded directly in the property document
      // No need to extract units - they're part of the property data

      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/mysql");
        const { v4: uuidv4 } = await import("uuid");
        const propId = `prop_${uuidv4().substring(0, 12)}`;
        const now = new Date();

        const isAdmin = user.isAdmin || (user.role && user.role.toUpperCase() === "ADMIN");
        const approvalStatus = isAdmin ? "APPROVED" : "PENDING";
        newPropertyData.approvalStatus = approvalStatus;

        const streetAddress = typeof newPropertyData.address === "string"
          ? newPropertyData.address
          : (newPropertyData.address?.street || "");

        // Ensure all units have an ID assigned before saving to detailsJson
        if (Array.isArray(newPropertyData.units)) {
          for (const u of newPropertyData.units) {
            u.id = u.id || u._id || `unit_${uuidv4().substring(0, 12)}`;
          }
        }

        await mysqlQuery(
          `INSERT INTO properties (
            id, name, type, description, address, city, state, postalCode, country,
            ownerId, status, approvalStatus, detailsJson, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            propId,
            newPropertyData.name,
            newPropertyData.type,
            newPropertyData.description || "",
            streetAddress,
            newPropertyData.address?.city || newPropertyData.city || "Montréal",
            newPropertyData.address?.state || newPropertyData.state || "QC",
            newPropertyData.address?.postalCode || newPropertyData.postalCode || "",
            newPropertyData.address?.country || newPropertyData.country || "Canada",
            user.id,
            newPropertyData.status || "AVAILABLE",
            approvalStatus,
            JSON.stringify(newPropertyData),
            now,
            now,
          ]
        );

        // Notify Super Admins if property is pending approval
        if (approvalStatus === "PENDING") {
          try {
            const adminUsers = await mysqlQuery<any[]>("SELECT id FROM users WHERE role = 'ADMIN'");
            for (const admin of adminUsers) {
              await mysqlQuery(
                "INSERT INTO notifications (id, userId, title, message, isRead, createdAt) VALUES (?, ?, ?, ?, 0, NOW(3))",
                [
                  `notif_${uuidv4().substring(0, 12)}`,
                  admin.id,
                  "🏠 Nouvelle propriété soumise pour validation",
                  `La propriété "${newPropertyData.name}" (${newPropertyData.address?.city || 'Montréal'}) a été soumise par un bailleur et est en attente de votre validation.`,
                ]
              );
            }
          } catch (notifErr) {
            console.warn("Failed to notify admins of new property:", notifErr);
          }
        }

        // Also insert any defined units into the units table
        if (Array.isArray(newPropertyData.units) && newPropertyData.units.length > 0) {
          for (const u of newPropertyData.units) {
            const uId = u.id;
            await mysqlQuery(
              `INSERT INTO units (
                id, propertyId, unitNumber, bedrooms, bathrooms, squareFootage,
                rentAmount, securityDeposit, status, createdAt, updatedAt
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE unitNumber=VALUES(unitNumber), rentAmount=VALUES(rentAmount)`,
              [
                uId,
                propId,
                String(u.unitNumber || u.name || "1"),
                Number(u.bedrooms) || 1,
                Number(u.bathrooms) || 1,
                Number(u.squareFootage) || 0,
                Number(u.rentAmount) || Number(u.rent) || 0,
                Number(u.securityDeposit) || Number(u.deposit) || 0,
                u.status || "AVAILABLE",
                now,
                now,
              ]
            );
          }
        }

        const responseData = {
          id: propId,
          _id: propId,
          ...newPropertyData,
          createdAt: now,
          updatedAt: now,
        };

        const unitsCount = newPropertyData.units?.length || 0;
        return createSuccessResponse(
          responseData,
          `Property created successfully${
            unitsCount > 0
              ? ` with ${unitsCount} unit${unitsCount > 1 ? "s" : ""}`
              : ""
          }`
        );
      }

      // Create the property with embedded units
      const property = new Property(newPropertyData);
      await property.save();

      // Populate owner and manager information
      await property.populate([
        { path: "ownerId", select: "firstName lastName email" },
        { path: "managerId", select: "firstName lastName email" },
      ]);

      // Return the complete property with embedded units
      const responseData = property.toObject ? property.toObject() : property;

      // Get units count from the embedded units array
      const unitsCount = property.units?.length || 0;

      return createSuccessResponse(
        responseData,
        `Property created successfully${
          unitsCount > 0
            ? ` with ${unitsCount} unit${unitsCount > 1 ? "s" : ""}`
            : ""
        }`,
        undefined
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// PUT /api/properties - Bulk update properties (admin only)
// ============================================================================

export const PUT = withPermissionAndDB(
  ["property_edit", "bulk_operations"],
  {
    requireAllPermissions: true,
  }
)(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      if (!user.isAdmin) {
        return createErrorResponse("Insufficient permissions", 403);
      }

      const { success, data: body, error } = await parseRequestBody(request);
      if (!success) {
        return createErrorResponse(error!, 400);
      }

      const { propertyIds, updates } = body;

      if (!Array.isArray(propertyIds) || propertyIds.length === 0) {
        return createErrorResponse("Property IDs array is required", 400);
      }

      if (!updates || typeof updates !== "object") {
        return createErrorResponse("Updates object is required", 400);
      }

      // Remove fields that shouldn't be bulk updated
      const allowedUpdates = { ...updates };
      delete allowedUpdates._id;
      delete allowedUpdates.ownerId;
      delete allowedUpdates.createdAt;
      delete allowedUpdates.updatedAt;
      // Strip deprecated fields that should only exist at unit level
      delete allowedUpdates.bedrooms;
      delete allowedUpdates.bathrooms;
      delete allowedUpdates.squareFootage;
      delete allowedUpdates.rentAmount;
      delete allowedUpdates.securityDeposit;
      // Structural and derived fields must never be bulk-$set: updateMany
      // bypasses document validation and hooks, so a `units` payload would
      // wholesale-replace every embedded unit subdocument (regenerating their
      // _ids and orphaning each Lease.unitId reference); `status`/`totalUnits`/
      // `isMultiUnit` are derived from units; soft-delete bookkeeping has its
      // own endpoint.
      delete allowedUpdates.units;
      delete allowedUpdates.status;
      delete allowedUpdates.totalUnits;
      delete allowedUpdates.isMultiUnit;
      delete allowedUpdates.deletedAt;
      delete allowedUpdates.deletedBy;

      // Perform bulk update
      const result = await Property.updateMany(
        { _id: { $in: propertyIds } },
        { $set: allowedUpdates }
      );

      return createSuccessResponse(
        {
          matchedCount: result.matchedCount,
          modifiedCount: result.modifiedCount,
        },
        `${result.modifiedCount} properties updated successfully`
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// DELETE /api/properties - Bulk delete properties (admin and manager)
// ============================================================================

export const DELETE = withPermissionAndDB(
  ["property_delete", "bulk_operations"],
  {
    requireAllPermissions: true,
  }
)(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      if (!user.isAdmin) {
        return createErrorResponse("Insufficient permissions", 403);
      }

      const { searchParams } = new URL(request.url);
      const propertyIds = searchParams.get("ids")?.split(",") || [];

      if (propertyIds.length === 0) {
        return createErrorResponse("Property IDs are required", 400);
      }

      // Check which properties exist and are not already deleted
      const existingProperties = await Property.collection
        .find({
          _id: {
            $in: propertyIds.map((id) => new mongoose.Types.ObjectId(id)),
          },
          deletedAt: null,
        })
        .toArray();

      if (existingProperties.length === 0) {
        return createErrorResponse(
          "No properties found to delete or all selected properties are already deleted",
          400
        );
      }

      const existingIds = existingProperties.map((p) => p._id);
      const now = new Date();

      // Cascade the soft delete to dependent records, mirroring the single
      // property DELETE. Without this, bulk-deleting a property left its
      // leases/invoices/payments live — orphaned and still billing. Finance is
      // preserved (soft-deleted, recoverable), not hard-deleted.
      const Lease = require("@/models/Lease").default;
      const Invoice = require("@/models/Invoice").default;
      const Payment = require("@/models/Payment").default;
      const Expense = require("@/models/Expense").default;
      const SecurityDeposit = require("@/models/SecurityDeposit").default;

      // Same invariant as the single-property DELETE: active and scheduled
      // reserving leases block deletion. Bulk soft-delete must never become an
      // implicit cancellation path for a pending signature workflow.
      const reservingLeaseCount = await Lease.countDocuments({
        propertyId: { $in: existingIds },
        status: {
          $in: [
            LeaseStatus.ACTIVE,
            LeaseStatus.PENDING,
            LeaseStatus.PENDING_SIGNATURE,
          ],
        },
        deletedAt: null,
      });
      if (reservingLeaseCount > 0) {
        return createErrorResponse(
          "Cannot delete properties with active, pending, or pending-signature leases. Terminate or cancel the leases first.",
          409
        );
      }

      await Promise.all([
        Lease.updateMany(
          { propertyId: { $in: existingIds }, deletedAt: null },
          { $set: { deletedAt: now } }
        ),
        Invoice.updateMany(
          { propertyId: { $in: existingIds }, deletedAt: null },
          { $set: { deletedAt: now } }
        ),
        Payment.updateMany(
          { propertyId: { $in: existingIds }, deletedAt: null },
          { $set: { deletedAt: now } }
        ),
        Expense.updateMany(
          { propertyId: { $in: existingIds }, deletedAt: null },
          { $set: { deletedAt: now } }
        ),
        SecurityDeposit.updateMany(
          { propertyId: { $in: existingIds }, deletedAt: null },
          { $set: { deletedAt: now } }
        ),
      ]);

      // Perform soft delete only on non-deleted properties
      const result = await Property.updateMany(
        { _id: { $in: existingIds } },
        { $set: { deletedAt: now, status: PropertyStatus.UNAVAILABLE } }
      );

      return createSuccessResponse(
        {
          matchedCount: result.matchedCount,
          modifiedCount: result.modifiedCount,
        },
        `${result.modifiedCount} properties deleted successfully`
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);
