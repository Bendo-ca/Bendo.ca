/**
 * PropertyPro - Individual Property API Routes
 * CRUD operations for individual properties
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Property, Lease } from "@/models";
import { UserRole, PropertyStatus, LeaseStatus } from "@/types";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withAccessAndDB,
  withPermissionAndDB,
  parseRequestBody,
  isValidObjectId,
} from "@/lib/api-utils";
import { propertyUpdateSchema, validateSchema } from "@/lib/validations";
import { calculatePropertyStatusFromUnits } from "@/utils/property-status-calculator";
import mongoose from "mongoose";
import { deleteFromR2 } from "@/lib/r2-server";
import { isR2Url, extractObjectKey } from "@/lib/r2";
import {
  mapPropertyUnitsPreservingIdentity,
  mergePropertyUnitsWithExisting,
} from "@/lib/properties/unit-identity";
import { isEnabledType } from "@/lib/properties/property-config";
import { getPropertyConfig } from "@/lib/services/property-config.service";

// ============================================================================
// GET /api/properties/[id] - Get a specific property
// ============================================================================

export const GET = withAccessAndDB({
  roles: [UserRole.TENANT],
  permissions: ["property_view"],
  match: "any",
})(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const { mysqlQuery } = await import("@/lib/mysql");
        const rows = await mysqlQuery<any[]>(
          "SELECT * FROM properties WHERE id = ? LIMIT 1",
          [id]
        );
        const row = rows?.[0];
        if (!row) return createErrorResponse("Property not found", 404);
        let details: any = {};
        try {
          details = JSON.parse(row.detailsJson || "{}");
        } catch {}

        const propertyImages: string[] = (
          details.images?.length
            ? details.images
            : row.image
              ? [row.image]
              : details.image
                ? [details.image]
                : []
        ).filter(Boolean);

        const rawUnits = details.units || [];
        const units = rawUnits.map((u: any, idx: number) => ({
          ...u,
          id: u.id || u._id || `${row.id}-${u.unitNumber || idx + 1}`,
          status: (u.status || "available").toLowerCase(),
          images: (u.images?.length ? u.images : propertyImages).filter(Boolean),
        }));

        const status = (row.status || "available").toLowerCase();
        const primaryImage = propertyImages[0] ?? "/landing/listing-1.jpg";

        return createSuccessResponse(
          {
            ...row,
            id: row.id,
            _id: row.id,
            name: row.name,
            type: (row.type || details.type || "apartment").toLowerCase(),
            description: row.description || details.description || "",
            status,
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
            images: propertyImages.length > 0 ? propertyImages : [primaryImage],
            amenities: details.amenities ?? [],
            units,
            totalUnits: units.length || 1,
            isMultiUnit: details.isMultiUnit ?? (units.length > 1),
            price: details.price ?? units[0]?.rentAmount ?? units[0]?.rent ?? 1200,
            bedrooms: details.bedrooms ?? units[0]?.bedrooms ?? 1,
            bathrooms: details.bathrooms ?? units[0]?.bathrooms ?? 1,
            squareFootage: details.squareFootage ?? units[0]?.squareFootage ?? 0,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          },
          "Property retrieved successfully"
        );
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid property ID", 400);
      }

      // Find the property
      const property = await Property.findById(id)
        .populate("ownerId", "firstName lastName email")
        .populate("managerId", "firstName lastName email");

      if (!property) {
        return createErrorResponse("Property not found", 404);
      }

      // Tenants can only view properties they hold (or held) a lease on.
      if (user.isTenant) {
        const hasLease = await Lease.exists({
          propertyId: property._id,
          tenantId: user.id,
          deletedAt: null,
        });
        if (!hasLease) {
          return createErrorResponse(
            "You can only view properties you are associated with",
            403
          );
        }
      }
      // Admin and Manager can view all company properties

      // Convert to plain object to ensure proper JSON serialization
      const propertyObject = property.toObject ? property.toObject() : property;

      // Tenants must not see other tenants' occupancy references.
      if (user.isTenant && Array.isArray(propertyObject.units)) {
        propertyObject.units = propertyObject.units.map((unit: any) => {
          const isOwnUnit = unit?.currentTenantId?.toString?.() === user.id;
          if (isOwnUnit) return unit;
          return {
            ...unit,
            currentTenantId: undefined,
            currentLeaseId: undefined,
          };
        });
      }

      // Derive property status from unit statuses whenever embedded units exist
      if (
        Array.isArray(propertyObject.units) &&
        propertyObject.units.length > 0
      ) {
        const unitStatuses = propertyObject.units
          .map((unit: any) => unit?.status)
          .filter((status: any): status is PropertyStatus =>
            Object.values(PropertyStatus).includes(status)
          );

        if (unitStatuses.length > 0) {
          propertyObject.status =
            calculatePropertyStatusFromUnits(unitStatuses);
        }
      }

      // Units are already embedded in the property document
      // No need to fetch separately - they're in propertyObject.units

      return createSuccessResponse(
        propertyObject,
        "Property retrieved successfully"
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// PUT /api/properties/[id] - Update a specific property
// ============================================================================

export const PUT = withPermissionAndDB("property_edit")(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const { mysqlQuery } = await import("@/lib/mysql");
        const rows = await mysqlQuery<any[]>(
          "SELECT * FROM properties WHERE id = ? LIMIT 1",
          [id]
        );
        const row = rows?.[0];
        if (!row) return createErrorResponse("Property not found", 404);

        const { success, data: body, error } = await parseRequestBody(request);
        if (!success) {
          return createErrorResponse(error!, 400);
        }

        let details: any = {};
        try {
          details = JSON.parse(row.detailsJson || "{}");
        } catch {}

        const updateData: any = body || {};
        const updatedDetails = {
          ...details,
          ...updateData,
          updatedAt: new Date(),
        };

        const streetAddress =
          typeof updatedDetails.address === "string"
            ? updatedDetails.address
            : (updatedDetails.address?.street || row.address);

        await mysqlQuery(
          `UPDATE properties SET
            name = ?, type = ?, description = ?, address = ?, city = ?, state = ?, postalCode = ?, country = ?, status = ?, detailsJson = ?, updatedAt = ?
           WHERE id = ?`,
          [
            updatedDetails.name ?? row.name,
            updatedDetails.type ?? row.type,
            updatedDetails.description ?? row.description,
            streetAddress,
            updatedDetails.address?.city || updatedDetails.city || row.city,
            updatedDetails.address?.state || updatedDetails.state || row.state,
            updatedDetails.address?.postalCode || updatedDetails.postalCode || row.postalCode,
            updatedDetails.address?.country || updatedDetails.country || row.country,
            updatedDetails.status || row.status,
            JSON.stringify(updatedDetails),
            new Date(),
            id,
          ]
        );

        return createSuccessResponse(
          { ...row, ...updatedDetails, id, _id: id },
          "Property updated successfully"
        );
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid property ID", 400);
      }

      const { success, data: body, error } = await parseRequestBody(request);
      if (!success) {
        return createErrorResponse(error!, 400);
      }

      // Find the property
      const property = await Property.findById(id);
      if (!property) {
        return createErrorResponse("Property not found", 404);
      }

      // Role-based authorization
      // Managers can update all properties (single company architecture)
      // Only admins can change ownership and manager assignments

      // Merge partial incoming units over their existing counterparts BEFORE
      // validation. The edit form submits only summary fields per unit, and
      // validating that sparse payload directly re-defaults every omitted
      // detail field (features, appliances, parking, utilities, notes,
      // attachments, dates) — wiping them on every property save. Identity and
      // occupancy preservation still happen after validation below.
      if (Array.isArray((body as any)?.units)) {
        (body as any).units = mergePropertyUnitsWithExisting(
          (body as any).units,
          (property.units as any[]) ?? []
        );
      }

      // Validate update data (partial schema)
      const validation = validateSchema(propertyUpdateSchema, body);
      if (!validation.success) {
        return createErrorResponse(validation.errors.join(", "), 400);
      }

      const updateData = validation.data;

      // Prevent certain fields from being updated by non-admins
      if (!user.isAdmin) {
        delete updateData.ownerId;
        if (user.isManager) {
          delete updateData.managerId;
        }
      }

      // Handle units in unified architecture
      const { units, status: requestedStatus, ...propertyUpdateData } =
        updateData;

      if (requestedStatus !== undefined && !Array.isArray(units)) {
        return createErrorResponse(
          "Property status is derived from unit statuses and cannot be updated directly",
          409
        );
      }

      // CHANGED types must be currently offered (admin-configurable). An
      // unchanged stored value always passes so legacy/disabled types never
      // block unrelated edits.
      const propertyConfig = await getPropertyConfig();
      if (
        propertyUpdateData.type !== undefined &&
        String(propertyUpdateData.type).toLowerCase() !==
          String(property.type).toLowerCase() &&
        !isEnabledType(propertyConfig.propertyTypes, propertyUpdateData.type)
      ) {
        return createErrorResponse(
          `Property type "${propertyUpdateData.type}" is not enabled. Enable it in Settings → Property Configuration or pick an offered type.`,
          400
        );
      }

      // Update the property data
      Object.assign(property, propertyUpdateData);

      // Update units if provided (unified architecture). Preserve existing
      // embedded unit _ids so lease/invoice/payment references (which point at
      // unit._id) are not orphaned when the array is rewritten. Match incoming
      // units to existing ones by _id first, then by unitNumber; only genuinely
      // new units receive a fresh _id.
      if (units && Array.isArray(units)) {
        const existingUnits: any[] = property.units || [];

        // New units and changed unit types must use an offered type; a unit
        // keeping its stored type passes even if that type is now disabled.
        const existingUnitById = new Map(
          existingUnits.map((unit: any) => [String(unit._id), unit])
        );
        const disallowedUnit = (units as any[]).find((unit: any) => {
          const existing = unit?._id
            ? existingUnitById.get(String(unit._id))
            : undefined;
          if (
            existing &&
            String(existing.unitType).toLowerCase() ===
              String(unit?.unitType).toLowerCase()
          ) {
            return false;
          }
          return !isEnabledType(propertyConfig.unitTypes, unit?.unitType);
        });
        if (disallowedUnit) {
          return createErrorResponse(
            `Unit type "${disallowedUnit.unitType}" is not enabled. Enable it in Settings → Property Configuration or pick an offered type.`,
            400
          );
        }

        const { mappedUnits, preservedIds } =
          mapPropertyUnitsPreservingIdentity(units as any[], existingUnits);

        const derivedStatus = calculatePropertyStatusFromUnits(
          mappedUnits.map((unit: any) => unit?.status)
        );
        if (
          requestedStatus !== undefined &&
          requestedStatus !== derivedStatus
        ) {
          return createErrorResponse(
            `Property status must be ${derivedStatus} for the submitted unit statuses`,
            409
          );
        }

        // Guard: refuse to drop a unit that still has a live (active, pending,
        // or pending-signature) lease. Removing such a unit from the array
        // orphans that lease's unitId (the root cause of the unit-id drift the
        // reconcile script has to repair). Make the caller terminate/reassign
        // those leases first.
        const liveLeases = await Lease.find({
          propertyId: property._id,
          status: {
            $in: [
              LeaseStatus.ACTIVE,
              LeaseStatus.PENDING,
              LeaseStatus.PENDING_SIGNATURE,
            ],
          },
          deletedAt: null,
        })
          .select("unitId")
          .lean();
        const droppedOccupied = liveLeases.filter(
          (l: any) => l.unitId && !preservedIds.has(String(l.unitId))
        );
        if (droppedOccupied.length > 0) {
          return createErrorResponse(
            `Cannot remove ${droppedOccupied.length} unit(s) that still have an active, pending, or pending-signature lease. Terminate or reassign those leases first.`,
            409
          );
        }

        property.units = mappedUnits as any;

        // Auto-calculate multi-unit status
        property.isMultiUnit = units.length > 1;
        property.totalUnits = units.length;
      }

      await property.save();

      // Populate owner and manager information
      await property.populate([
        { path: "ownerId", select: "firstName lastName email" },
        { path: "managerId", select: "firstName lastName email" },
      ]);

      return createSuccessResponse(property, "Property updated successfully");
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// DELETE /api/properties/[id] - Delete a specific property
// ============================================================================

export const DELETE = withPermissionAndDB("property_delete")(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const { mysqlQuery } = await import("@/lib/mysql");
        await mysqlQuery("DELETE FROM units WHERE propertyId = ?", [id]);
        await mysqlQuery("DELETE FROM properties WHERE id = ?", [id]);
        return createSuccessResponse(null, "Property deleted successfully");
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid property ID", 400);
      }

      // Find the property (bypass soft-delete query middleware)
      const rawProperty = await Property.collection.findOne({
        _id: new mongoose.Types.ObjectId(id),
      });
      if (!rawProperty) {
        return createErrorResponse("Property not found", 404);
      }
      // If already soft-deleted, return appropriate error
      if (rawProperty.deletedAt) {
        return createErrorResponse("Property has already been deleted", 410);
      }

      // A property cannot disappear while a lease owns or reserves one of its
      // units. Deletion must not silently cancel pending signature workflows.
      const Lease = require("@/models/Lease").default;
      const reservingLease = await Lease.findOne({
        propertyId: id,
        status: {
          $in: [
            LeaseStatus.ACTIVE,
            LeaseStatus.PENDING,
            LeaseStatus.PENDING_SIGNATURE,
          ],
        },
        deletedAt: null,
      })
        .select("_id status")
        .lean();

      if (reservingLease) {
        return createErrorResponse(
          `Cannot delete property with a ${reservingLease.status} lease. Terminate or cancel all reserving leases first.`,
          409
        );
      }

      // Soft-delete the property and cascade to its dependent records so that
      // no leases/invoices/payments are left pointing at a removed property.
      // Finance is preserved (recoverable) instead of being orphaned by a hard
      // delete. `deletedAt: null` matches both null and missing fields. Images
      // are intentionally kept in storage so an archived property can be
      // restored intact.
      const now = new Date();
      const propObjectId = new mongoose.Types.ObjectId(id);

      const Invoice = require("@/models/Invoice").default;
      const Payment = require("@/models/Payment").default;
      const Expense = require("@/models/Expense").default;
      const SecurityDeposit = require("@/models/SecurityDeposit").default;

      await Promise.all([
        Lease.updateMany(
          { propertyId: propObjectId, deletedAt: null },
          { $set: { deletedAt: now } }
        ),
        Invoice.updateMany(
          { propertyId: propObjectId, deletedAt: null },
          { $set: { deletedAt: now } }
        ),
        Payment.updateMany(
          { propertyId: propObjectId, deletedAt: null },
          { $set: { deletedAt: now } }
        ),
        Expense.updateMany(
          { propertyId: propObjectId, deletedAt: null },
          { $set: { deletedAt: now } }
        ),
        SecurityDeposit.updateMany(
          { propertyId: propObjectId, deletedAt: null },
          { $set: { deletedAt: now } }
        ),
      ]);

      await Property.updateOne(
        { _id: propObjectId },
        { $set: { deletedAt: now } }
      );

      return createSuccessResponse({ id }, "Property deleted");
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// PATCH /api/properties/[id] - Partial update (status change, etc.)
// ============================================================================

export const PATCH = withPermissionAndDB("property_edit")(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const { mysqlQuery } = await import("@/lib/mysql");
        const rows = await mysqlQuery<any[]>(
          "SELECT * FROM properties WHERE id = ? LIMIT 1",
          [id]
        );
        const row = rows?.[0];
        if (!row) return createErrorResponse("Property not found", 404);

        const { success, data: body, error } = await parseRequestBody(request);
        if (!success) {
          return createErrorResponse(error!, 400);
        }

        let details: any = {};
        try {
          details = JSON.parse(row.detailsJson || "{}");
        } catch {}

        const { action, ...data } = body;
        if (action === "addImages" && Array.isArray(data.images)) {
          details.images = [...(details.images || []), ...data.images];
        } else if (action === "removeImages" && Array.isArray(data.images)) {
          details.images = (details.images || []).filter(
            (img: string) => !data.images.includes(img)
          );
        } else if (action === "addAmenities" && Array.isArray(data.amenities)) {
          details.amenities = [...(details.amenities || []), ...data.amenities];
        } else if (action === "removeAmenities" && Array.isArray(data.amenityNames)) {
          details.amenities = (details.amenities || []).filter(
            (a: any) => !data.amenityNames.includes(typeof a === "string" ? a : a.name)
          );
        } else {
          return createErrorResponse("Invalid action", 400);
        }

        await mysqlQuery(
          "UPDATE properties SET detailsJson = ?, updatedAt = ? WHERE id = ?",
          [JSON.stringify(details), new Date(), id]
        );

        return createSuccessResponse(
          { ...row, ...details, id, _id: id },
          `Property ${action} completed successfully`
        );
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid property ID", 400);
      }

      const { success, data: body, error } = await parseRequestBody(request);
      if (!success) {
        return createErrorResponse(error!, 400);
      }

      // Find the property
      const property = await Property.findById(id);
      if (!property) {
        return createErrorResponse("Property not found", 404);
      }

      // Role-based authorization
      // Managers can update all properties (single company architecture)
      // Only admins can change ownership and manager assignments

      // Handle specific patch operations
      const { action, ...data } = body;

      // Storage cleanup targets are collected here and deleted only AFTER the
      // database save succeeds; deleting first left live documents pointing at
      // missing objects whenever the save was rejected.
      let imagesToCleanup: string[] = [];

      switch (action) {
        case "updateStatus":
          if (!data.status) {
            return createErrorResponse("Status is required", 400);
          }
          return createErrorResponse(
            "Property status is derived from unit and lease lifecycle state. Update the relevant unit or lease instead.",
            409
          );

        case "addImages":
          if (!Array.isArray(data.images)) {
            return createErrorResponse("Images array is required", 400);
          }
          property.images.push(...data.images);
          break;

        case "removeImages":
          if (!Array.isArray(data.images)) {
            return createErrorResponse("Images array is required", 400);
          }

          // Remove from the document now; storage cleanup happens after save
          imagesToCleanup = data.images;
          property.images = property.images.filter(
            (img) => !data.images.includes(img)
          );
          break;

        case "addAmenities":
          if (!Array.isArray(data.amenities)) {
            return createErrorResponse("Amenities array is required", 400);
          }
          property.amenities.push(...data.amenities);
          break;

        case "removeAmenities":
          if (!Array.isArray(data.amenityNames)) {
            return createErrorResponse("Amenity names array is required", 400);
          }
          property.amenities = property.amenities.filter(
            (amenity) => !data.amenityNames.includes(amenity.name)
          );
          break;

        default:
          return createErrorResponse("Invalid action", 400);
      }

      await property.save();

      // Best-effort storage cleanup once the database change is durable
      if (imagesToCleanup.length > 0) {
        const deletePromises = imagesToCleanup.map(async (imageUrl: string) => {
          try {
            // Extract object key from URL
            let objectKey: string | null = imageUrl;
            if (
              imageUrl.startsWith("http://") ||
              imageUrl.startsWith("https://")
            ) {
              if (isR2Url(imageUrl)) {
                objectKey = extractObjectKey(imageUrl);
              } else {
                console.warn(`Skipping non-R2 URL: ${imageUrl}`);
                return;
              }
            }

            if (!objectKey) {
              console.warn(`Could not extract object key from: ${imageUrl}`);
              return;
            }

            const deleted = await deleteFromR2(objectKey);
            if (!deleted) {
              console.warn(`Failed to delete image from storage: ${imageUrl}`);
            }
          } catch (error) {
            console.error(
              `Error deleting image from storage: ${imageUrl}`,
              error
            );
            // Continue even if storage deletion fails
          }
        });

        await Promise.allSettled(deletePromises);
      }

      return createSuccessResponse(
        property,
        `Property ${action} completed successfully`
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);
