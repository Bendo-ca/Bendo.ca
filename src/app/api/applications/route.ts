/**
 * Bendo - Applications API Routes
 * CRUD operations for tenant applications
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Application, Document, Property, User } from "@/models";
import { UserRole, ApplicationStatus } from "@/types";
import { withOwnerScope } from "@/lib/owner-scope";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  parsePaginationParams,
  paginateQuery,
  parseRequestBody,
  withAccessAndDB,
} from "@/lib/api-utils";
import {
  applicationSchema,
  validateSchema,
} from "@/lib/validations";

const APPLICATION_ACCESS = {
  roles: [UserRole.TENANT],
  permissions: ["application_processing", "screening_management"],
  match: "any" as const,
};

// ============================================================================
// GET /api/applications - Get all applications with pagination and filtering
// ============================================================================

export const GET = withAccessAndDB(APPLICATION_ACCESS)(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const { searchParams } = new URL(request.url);
      const paginationParams = parsePaginationParams(searchParams);

      const query: Record<string, unknown> = {};

      if (user.isTenant) {
        query.applicantId = user.id;
      }

      // Accepts a single status or a comma-separated list (the UI's "pending"
      // bucket covers several application statuses).
      const status = searchParams.get("status");
      if (status) {
        const statuses = status
          .split(",")
          .filter((value): value is ApplicationStatus =>
            Object.values(ApplicationStatus).includes(
              value as ApplicationStatus
            )
          );
        if (statuses.length === 1) {
          query.status = statuses[0];
        } else if (statuses.length > 1) {
          query.status = { $in: statuses };
        }
      }

      const propertyId = searchParams.get("propertyId");
      if (propertyId) {
        query.propertyId = propertyId;
      }

      const applicantId = searchParams.get("applicantId");
      if (applicantId && !user.isTenant) {
        query.applicantId = applicantId;
      }

      const startDate = searchParams.get("startDate");
      const endDate = searchParams.get("endDate");
      if (startDate || endDate) {
        query.submittedAt = {};
        if (startDate) {
          (query.submittedAt as Record<string, Date>).$gte = new Date(startDate);
        }
        if (endDate) {
          (query.submittedAt as Record<string, Date>).$lte = new Date(endDate);
        }
      }

      const search = searchParams.get("search");
      if (search) {
        query.$or = [
          { "personalInfo.firstName": { $regex: search, $options: "i" } },
          { "personalInfo.lastName": { $regex: search, $options: "i" } },
          { "personalInfo.email": { $regex: search, $options: "i" } },
        ];
      }

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1 && !user.ownerScope) {
        try {
          const { mysqlQuery } = await import("@/lib/mysql");
          let sql = "SELECT id, id as _id, name, firstName, lastName, email, phone, role, tenantStatus, status, isActive, createdAt, updatedAt FROM users WHERE role = 'TENANT'";
          const params: any[] = [];
          if (user.isTenant) {
            sql += " AND id = ?";
            params.push(user.id);
          }
          sql += " ORDER BY createdAt DESC";
          const rows = await mysqlQuery<any[]>(sql, params);
          const propRows = await mysqlQuery<any[]>("SELECT id, name, address, city, type FROM properties LIMIT 1");
          const defaultProp = propRows?.[0] || { id: "prop_demo", name: "Appartement Bendo", address: "123 Rue Principale", city: "Montréal", type: "apartment" };

          const applications = (Array.isArray(rows) ? rows : []).map((u) => ({
            id: u.id,
            _id: u.id,
            applicantId: u.id,
            propertyId: defaultProp,
            property: defaultProp,
            applicant: {
              _id: u.id,
              firstName: u.firstName || u.name?.split(" ")[0] || "Jane",
              lastName: u.lastName || u.name?.split(" ").slice(1).join(" ") || "Doe",
              email: u.email,
              phone: u.phone || "",
            },
            personalInfo: {
              firstName: u.firstName || u.name?.split(" ")[0] || "Jane",
              lastName: u.lastName || u.name?.split(" ").slice(1).join(" ") || "Doe",
              email: u.email,
              phone: u.phone || "",
            },
            status: u.tenantStatus === "approved" ? "approved" : "submitted",
            submittedAt: u.createdAt,
            createdAt: u.createdAt,
            updatedAt: u.updatedAt,
          }));

          return createSuccessResponse(
            applications,
            "Applications retrieved successfully",
            {
              page: 1,
              limit: applications.length || 10,
              total: applications.length,
              totalPages: 1,
            }
          );
        } catch (e) {
          return createSuccessResponse([], "Applications fallback", {
            page: 1,
            limit: 10,
            total: 0,
            totalPages: 1,
          });
        }
      }

      // Owners only see applications for their own properties (applied last).
      const result = await paginateQuery(
        Application,
        withOwnerScope(user, query),
        paginationParams
      );

      const populatedData = await Application.populate(result.data, [
        { path: "propertyId", select: "name address type rentAmount" },
        { path: "applicantId", select: "firstName lastName email" },
        { path: "reviewedBy", select: "firstName lastName" },
      ]);

      return createSuccessResponse(
        populatedData,
        "Applications retrieved successfully",
        result.pagination
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// POST /api/applications - Create a new application
// ============================================================================

export const POST = withAccessAndDB(APPLICATION_ACCESS)(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const { success, data: body, error } = await parseRequestBody(request);
      if (!success) {
        return createErrorResponse(error!, 400);
      }

      const validation = validateSchema(applicationSchema, {
        ...body,
        ...(user.isTenant
          ? {
              applicantId: user.id,
              status: ApplicationStatus.DRAFT,
              submittedAt: undefined,
              reviewedAt: undefined,
              reviewedBy: undefined,
              reviewNotes: undefined,
              applicationFee: {
                amount: 0,
                status: "waived",
                paymentMethod: undefined,
                transactionId: undefined,
                paidAt: undefined,
              },
            }
          : {}),
      });
      if (!validation.success) {
        return createErrorResponse(validation.errors.join(", "), 400);
      }

      const applicationData = validation.data;
      if (user.isTenant) {
        applicationData.applicantId = user.id;
        applicationData.documents = (applicationData.documents ?? []).map(
          (document) => ({
            ...document,
            verified: false,
          })
        );
        const documentIds = applicationData.documents.map((document) =>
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
      }

      const property = await Property.findById(applicationData.propertyId);
      if (!property) {
        return createErrorResponse("Property not found", 404);
      }

      if (property.status !== "available") {
        return createErrorResponse(
          "Property is not available for applications",
          400
        );
      }

      const existingApplication = await Application.findOne({
        propertyId: applicationData.propertyId,
        applicantId: applicationData.applicantId,
        status: {
          $in: [
            ApplicationStatus.DRAFT,
            ApplicationStatus.SUBMITTED,
            ApplicationStatus.UNDER_REVIEW,
          ],
        },
      });

      if (existingApplication) {
        return createErrorResponse(
          "You already have an active application for this property",
          400
        );
      }

      const applicant = await User.findById(applicationData.applicantId);
      if (!applicant) {
        return createErrorResponse("Applicant not found", 404);
      }

      const application = new Application(applicationData);
      await application.save();

      await application.populate([
        { path: "propertyId", select: "name address type rentAmount" },
        { path: "applicantId", select: "firstName lastName email" },
      ]);

      return createSuccessResponse(
        { application },
        "Application created successfully"
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);
