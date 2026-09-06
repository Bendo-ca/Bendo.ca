/**
 * PropertyPro - Units API Routes
 * Handle CRUD operations for property units
 */

import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { Property } from "@/models";
import { PropertyStatus } from "@/types";
import {
  AuthenticatedAccessUser,
  isValidObjectId,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { unitSchema, validateSchema } from "@/lib/validations";
import { normalizeUnitInput } from "@/lib/properties/unit-input";
import { isEnabledType } from "@/lib/properties/property-config";
import { getPropertyConfig } from "@/lib/services/property-config.service";

// GET /api/properties/[id]/units - Get all units for a property
// Permission-based (not role-based) so custom roles with property permissions
// work; tenants hold neither permission, matching the previous staff-only rule.
export const GET = withPermissionAndDB("property_view")(
  async (
    _user: AuthenticatedAccessUser,
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      // Await params before using its properties
      const { id } = await params;

      if (!isValidObjectId(id)) {
        return NextResponse.json(
          { error: "Invalid property ID" },
          { status: 400 }
        );
      }

      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/mysql");
        const props = await mysqlQuery<any[]>("SELECT * FROM properties WHERE id = ?", [id]);
        if (!props || props.length === 0) {
          return NextResponse.json(
            { error: "Property not found" },
            { status: 404 }
          );
        }
        const prop = props[0];
        let units: any[] = [];
        try {
          const details = JSON.parse(prop.detailsJson || "{}");
          units = details.units || [];
        } catch (e) {}

        const dbUnits = await mysqlQuery<any[]>("SELECT * FROM units WHERE propertyId = ?", [id]);
        if (dbUnits && dbUnits.length > 0) {
          for (const u of dbUnits) {
            if (!units.some((existing: any) => existing.id === u.id || existing._id === u.id)) {
              units.push({
                ...u,
                _id: u.id,
              });
            }
          }
        }

        return NextResponse.json(units);
      }

      // Verify property exists and user has access
      const property = await Property.findById(id);
      if (!property) {
        return NextResponse.json(
          { error: "Property not found" },
          { status: 404 }
        );
      }

      // Get all units from the embedded units array
      const units = property.units || [];

      return NextResponse.json(units);
    } catch (error) {
      return NextResponse.json(
        { error: "Internal server error" },
        { status: 500 }
      );
    }
  }
);

// POST /api/properties/[id]/units - Create a new unit
export const POST = withPermissionAndDB("property_edit")(
  async (
    _user: AuthenticatedAccessUser,
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      // Await params before using its properties
      const { id } = await params;

      if (!isValidObjectId(id)) {
        return NextResponse.json(
          { error: "Invalid property ID" },
          { status: 400 }
        );
      }

      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/mysql");
        const { v4: uuidv4 } = await import("uuid");
        const props = await mysqlQuery<any[]>("SELECT * FROM properties WHERE id = ?", [id]);
        if (!props || props.length === 0) {
          return NextResponse.json(
            { error: "Property not found" },
            { status: 404 }
          );
        }
        const prop = props[0];
        const body = await _request.json();
        const unitId = `unit_${uuidv4().substring(0, 12)}`;
        const now = new Date();

        const newUnit = {
          id: unitId,
          _id: unitId,
          propertyId: id,
          unitNumber: body.unitNumber,
          unitType: body.unitType || "Apartment",
          floor: body.floor || 1,
          bedrooms: body.bedrooms || 1,
          bathrooms: body.bathrooms || 1,
          squareFootage: body.squareFootage || 500,
          rentAmount: body.rentAmount || 1000,
          securityDeposit: body.securityDeposit || 0,
          status: PropertyStatus.AVAILABLE,
          images: body.images || [],
          createdAt: now,
          updatedAt: now,
        };

        let details: any = {};
        try {
          details = JSON.parse(prop.detailsJson || "{}");
        } catch (e) {}
        if (!Array.isArray(details.units)) details.units = [];
        details.units.push(newUnit);

        await mysqlQuery(
          `INSERT INTO units (id, propertyId, unitNumber, bedrooms, bathrooms, squareFootage, rentAmount, securityDeposit, status, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            unitId,
            id,
            newUnit.unitNumber,
            newUnit.bedrooms,
            newUnit.bathrooms,
            newUnit.squareFootage,
            newUnit.rentAmount,
            newUnit.securityDeposit,
            newUnit.status,
            now,
            now,
          ]
        );

        await mysqlQuery("UPDATE properties SET detailsJson = ?, updatedAt = ? WHERE id = ?", [
          JSON.stringify(details),
          now,
          id,
        ]);

        return NextResponse.json(newUnit, { status: 201 });
      }

      // Verify property exists and user has access
      const property = await Property.findById(id);
      if (!property) {
        return NextResponse.json(
          { error: "Property not found" },
          { status: 404 }
        );
      }

      const body = await _request.json();

      const validation = validateSchema(unitSchema, {
        ...normalizeUnitInput(body),
        // New-unit occupancy can only be established by activating a lease.
        status: PropertyStatus.AVAILABLE,
      });
      if (!validation.success) {
        return NextResponse.json(
          { error: "Validation error", details: validation.errors },
          { status: 400 }
        );
      }
      const { _id: _discardedId, ...validatedUnitData } = validation.data;
      const unitData = {
        ...validatedUnitData,
        status: PropertyStatus.AVAILABLE,
      };

      // New units may only use unit types the admin currently offers.
      const propertyConfig = await getPropertyConfig();
      if (!isEnabledType(propertyConfig.unitTypes, unitData.unitType)) {
        return NextResponse.json(
          {
            error: `Unit type "${unitData.unitType}" is not enabled. Enable it in Settings → Property Configuration or pick an offered type.`,
          },
          { status: 400 }
        );
      }

      // Check if unit number already exists in the embedded units array
      const existingUnit = property.units.find(
        (unit: any) => unit.unitNumber === unitData.unitNumber
      );

      if (existingUnit) {
        return NextResponse.json(
          { error: "Unit number already exists for this property" },
          { status: 400 }
        );
      }

      // Add the unit to the embedded units array
      property.units.push(unitData as any);

      // Update property metadata
      property.totalUnits = property.units.length;
      property.isMultiUnit = property.units.length > 1;

      await property.save();

      // Get the newly added unit (last one in the array)
      const newUnit = property.units[property.units.length - 1];

      // Trigger property status synchronization after unit creation
      let syncWarning: string | null = null;

      try {
        const { propertyStatusSynchronizer } = await import(
          "@/lib/services/property-status-sync.service"
        );

        await propertyStatusSynchronizer.syncPropertyStatus(id, {
          triggeredBy: `unit-creation:${newUnit._id}`,
          logChanges: true,
        });
      } catch (syncError) {
        const baseWarning =
          "Unit created but status synchronization could not be verified";
        syncWarning =
          syncError instanceof Error && syncError.message
            ? `${baseWarning}: ${syncError.message}`
            : baseWarning;
      }

      const responsePayload = NextResponse.json(newUnit, { status: 201 });
      if (syncWarning) {
        responsePayload.headers.set("x-propertypro-warning", syncWarning);
      }

      return responsePayload;
    } catch (error: any) {
      if (error.name === "VersionError") {
        return NextResponse.json(
          { error: "Property changed while the unit was being added. Refresh and retry." },
          { status: 409 }
        );
      }
      if (error.name === "ValidationError") {
        return NextResponse.json(
          { error: "Validation error", details: error.errors },
          { status: 400 }
        );
      }

      return NextResponse.json(
        { error: "Internal server error" },
        { status: 500 }
      );
    }
  }
);
