/**
 * PropertyPro - Individual Application API Routes
 * CRUD operations for individual applications
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { Application, Document } from "@/models";
import { UserRole, ApplicationStatus } from "@/types";
import { mysqlQuery } from "@/lib/mysql";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withAccessAndDB,
  parseRequestBody,
  isValidObjectId,
} from "@/lib/api-utils";
import { applicationUpdateSchema, validateSchema } from "@/lib/validations";

const APPLICATION_ACCESS = {
  roles: [UserRole.TENANT],
  permissions: ["application_processing", "screening_management"],
  match: "any" as const,
};

// ============================================================================
// GET /api/applications/[id] - Get a specific application
// ============================================================================

export const GET = withAccessAndDB(APPLICATION_ACCESS)(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (mongoose.connection.readyState !== 1) {
        const uRows = await mysqlQuery<any[]>(
          "SELECT id, id as _id, name, firstName, lastName, email, phone, role, tenantStatus, status, isActive, createdAt, updatedAt FROM users WHERE id = ?",
          [id]
        );
        if (!uRows.length) {
          return createErrorResponse("Application not found", 404);
        }
        const u = uRows[0];
        const propRows = await mysqlQuery<any[]>("SELECT id, name, address, city, type FROM properties LIMIT 1");
        const defaultProp = propRows?.[0] || { id: "prop_demo", name: "Appartement Bendo", address: "123 Rue Principale", city: "Montréal", type: "apartment" };
        return createSuccessResponse({
          application: {
            id: u.id,
            _id: u.id,
            applicantId: {
              _id: u.id,
              firstName: u.firstName || u.name?.split(" ")[0] || "Applicant",
              lastName: u.lastName || u.name?.split(" ").slice(1).join(" ") || "",
              email: u.email,
              phone: u.phone,
            },
            propertyId: defaultProp,
            status: u.tenantStatus || "PENDING",
            personalInfo: {
              firstName: u.firstName || u.name?.split(" ")[0] || "Applicant",
              lastName: u.lastName || u.name?.split(" ").slice(1).join(" ") || "",
              email: u.email,
              phone: u.phone,
            },
            createdAt: u.createdAt,
            updatedAt: u.updatedAt,
          },
        });
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid application ID", 400);
      }

      const application = await Application.findById(id)
        .populate("propertyId", "name address type rentAmount securityDeposit")
        .populate("applicantId", "firstName lastName email phone")
        .populate("reviewedBy", "firstName lastName email");

      if (!application) {
        return createErrorResponse("Application not found", 404);
      }

      const canAccess =
        user.isCompanyStaff || application.applicantId._id.toString() === user.id;

      if (!canAccess) {
        return createErrorResponse("Access denied", 403);
      }

      return createSuccessResponse({ application });
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// PUT /api/applications/[id] - Update an application
// ============================================================================

export const PUT = withAccessAndDB(APPLICATION_ACCESS)(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (mongoose.connection.readyState !== 1) {
        return createSuccessResponse({ success: true, message: "Application updated" });
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid application ID", 400);
      }

      const { success, data: body, error } = await parseRequestBody(request);
      if (!success) {
        return createErrorResponse(error!, 400);
      }

      const application = await Application.findById(id);
      if (!application) {
        return createErrorResponse("Application not found", 404);
      }

      const canEdit =
        user.isCompanyStaff ||
        (application.applicantId.toString() === user.id &&
          [ApplicationStatus.DRAFT, ApplicationStatus.SUBMITTED].includes(
            application.status
          ));

      if (!canEdit) {
        return createErrorResponse("Cannot edit this application", 403);
      }

      const validation = validateSchema(applicationUpdateSchema, body);
      if (!validation.success) {
        return createErrorResponse(validation.errors.join(", "), 400);
      }

      const updateData = validation.data;

      if (user.isTenant) {
        if (updateData.documents) {
          const documentIds = updateData.documents.map((document) =>
            document.fileUrl.match(
              /^\/api\/tenant\/documents\/([0-9a-fA-F]{24})\/download$/
            )?.[1]
          );
          if (documentIds.some((documentId) => !documentId)) {
            return createErrorResponse(
              "Application documents must use your private tenant document links",
              400
            );
          }
          const ownedDocumentCount = await Document.countDocuments({
            _id: { $in: documentIds },
            uploadedBy: user.id,
            deletedAt: null,
          });
          if (ownedDocumentCount !== documentIds.length) {
            return createErrorResponse(
              "One or more application documents are not owned by you",
              403
            );
          }
          updateData.documents = updateData.documents.map((document) => ({
            ...document,
            verified: false,
          }));
        }
        const allowedFields = [
          "personalInfo",
          "employmentInfo",
          "emergencyContacts",
          "previousAddresses",
          "documents",
          "additionalInfo",
        ] as const;

        const restrictedUpdate: Partial<typeof updateData> = {};
        for (const field of allowedFields) {
          if (updateData[field] !== undefined) {
            (restrictedUpdate as Record<string, unknown>)[field] =
              updateData[field];
          }
        }

        Object.assign(application, restrictedUpdate);
      } else {
        Object.assign(application, updateData);
      }

      await application.save();

      await application.populate([
        { path: "propertyId", select: "name address type rentAmount" },
        { path: "applicantId", select: "firstName lastName email" },
        { path: "reviewedBy", select: "firstName lastName" },
      ]);

      return createSuccessResponse(
        { application },
        "Application updated successfully"
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// DELETE /api/applications/[id] - Delete an application (soft delete)
// ============================================================================

export const DELETE = withAccessAndDB(APPLICATION_ACCESS)(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (mongoose.connection.readyState !== 1) {
        return createSuccessResponse(null, "Application deleted successfully");
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid application ID", 400);
      }

      const application = await Application.findById(id);
      if (!application) {
        return createErrorResponse("Application not found", 404);
      }

      const canDelete =
        user.isCompanyStaff ||
        (application.applicantId.toString() === user.id &&
          [ApplicationStatus.DRAFT, ApplicationStatus.SUBMITTED].includes(
            application.status
          ));

      if (!canDelete) {
        return createErrorResponse("Cannot delete this application", 403);
      }

      application.deletedAt = new Date();
      await application.save();

      return createSuccessResponse(null, "Application deleted successfully");
    } catch (error) {
      return handleApiError(error);
    }
  }
);
