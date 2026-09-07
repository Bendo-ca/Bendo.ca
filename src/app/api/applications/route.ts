/**
 * PropertyPro - Applications API Routes
 * CRUD operations for tenant applications
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Application, Document, Property, User } from "@/models";
import { UserRole, ApplicationStatus } from "@/types";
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
  roles: [UserRole.TENANT, UserRole.MANAGER, UserRole.ADMIN, "LANDLORD", "ADMIN", "MANAGER"],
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
      if (mongoose.connection.readyState !== 1) {
        try {
          const { mysqlQuery } = await import("@/lib/mysql");
          let sql = `
            SELECT 
              a.*,
              p.name as propertyName, p.address as propertyAddress, p.city as propertyCity, p.type as propertyType, p.ownerId as propertyOwnerId,
              u.unitNumber, u.rentAmount, u.securityDeposit,
              usr.firstName as applicantFirstName, usr.lastName as applicantLastName, usr.email as applicantEmail, usr.phone as applicantPhone, usr.avatar as applicantAvatar
            FROM applications a
            LEFT JOIN properties p ON a.propertyId = p.id
            LEFT JOIN units u ON a.unitId = u.id
            LEFT JOIN users usr ON a.applicantId = usr.id
            WHERE a.deletedAt IS NULL
          `;
          const params: any[] = [];
          if (user.isTenant) {
            sql += " AND a.applicantId = ?";
            params.push(user.id);
          } else if (!user.isAdmin) {
            // Landlord / Manager sees ONLY applications for their own properties!
            sql += " AND a.ownerId = ?";
            params.push(user.id);
          }

          if (propertyId) {
            sql += " AND a.propertyId = ?";
            params.push(propertyId);
          }
          if (applicantId && !user.isTenant) {
            sql += " AND a.applicantId = ?";
            params.push(applicantId);
          }
          if (status && status !== "all") {
            sql += " AND a.status = ?";
            params.push(status);
          }

          sql += " ORDER BY a.createdAt DESC";
          const rows = await mysqlQuery<any[]>(sql, params);

          const applications = (Array.isArray(rows) ? rows : []).map((row) => {
            let details: any = {};
            try {
              if (row.detailsJson) details = JSON.parse(row.detailsJson);
            } catch {}

            const firstName = row.applicantFirstName || row.applicantName?.split(" ")[0] || "Locataire";
            const lastName = row.applicantLastName || row.applicantName?.split(" ").slice(1).join(" ") || "";
            const email = row.applicantEmail || "";
            const phone = row.applicantPhone || "";

            return {
              id: row.id,
              _id: row.id,
              applicantId: row.applicantId,
              propertyId: {
                id: row.propertyId,
                _id: row.propertyId,
                name: row.propertyName || "Propriété",
                address: row.propertyAddress || "",
                city: row.propertyCity || "",
                rentAmount: Number(row.rentAmount || 0),
              },
              property: {
                id: row.propertyId,
                _id: row.propertyId,
                name: row.propertyName || "Propriété",
                address: row.propertyAddress || "",
                city: row.propertyCity || "",
                rentAmount: Number(row.rentAmount || 0),
              },
              unit: {
                id: row.unitId,
                _id: row.unitId,
                unitNumber: row.unitNumber || "1",
                rentAmount: Number(row.rentAmount || 0),
                securityDeposit: Number(row.securityDeposit || 0),
              },
              applicant: {
                _id: row.applicantId,
                firstName,
                lastName,
                email,
                phone,
                avatar: row.applicantAvatar || row.idDocumentUrl || null,
              },
              personalInfo: {
                firstName,
                lastName,
                email,
                phone,
              },
              employmentInfo: {
                employer: row.employer || details?.employmentInfo?.employer || "Non spécifié",
                position: row.jobTitle || details?.employmentInfo?.position || "Non spécifié",
                income: row.monthlyIncome ? Number(row.monthlyIncome) * 12 : details?.employmentInfo?.income || 0,
              },
              moveInDate: row.moveInDate,
              leaseTermMonths: row.leaseTermMonths || 12,
              notes: row.notes,
              reviewNotes: row.reviewNotes,
              status: row.status || "submitted",
              submittedAt: row.createdAt,
              createdAt: row.createdAt,
              updatedAt: row.updatedAt,
            };
          });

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
          console.error("Failed to query MySQL applications:", e);
          return createSuccessResponse([], "Applications fallback", {
            page: 1,
            limit: 10,
            total: 0,
            totalPages: 1,
          });
        }
      }

      const result = await paginateQuery(Application, query, paginationParams);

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
      }

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery, mysqlExecute } = await import("@/lib/mysql");
        const propRows = await mysqlQuery<any[]>("SELECT * FROM properties WHERE id = ? LIMIT 1", [applicationData.propertyId]);
        if (!propRows.length) {
          return createErrorResponse("Property not found", 404);
        }
        const prop = propRows[0];
        const crypto = await import("crypto");
        const appId = crypto.randomUUID();
        const applicantId = user.id;
        const applicantName = `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email;
        const appPayload = applicationData as any;

        await mysqlExecute(
          `INSERT INTO applications (
            id, propertyId, unitId, applicantId, ownerId, status, moveInDate, leaseTermMonths, monthlyIncome, employer, jobTitle, applicantName, applicantEmail, applicantPhone, detailsJson, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [
            appId,
            applicationData.propertyId,
            appPayload.unitId || null,
            applicantId,
            prop.ownerId,
            appPayload.moveInDate ? new Date(appPayload.moveInDate) : null,
            appPayload.leaseTermMonths || 12,
            appPayload.employmentInfo?.income ? Number(appPayload.employmentInfo.income) / 12 : null,
            appPayload.employmentInfo?.employer || null,
            appPayload.employmentInfo?.position || null,
            applicantName,
            user.email,
            (user as any).phone || null,
            JSON.stringify(applicationData),
          ]
        );

        return createSuccessResponse(
          { application: { id: appId, _id: appId, ...applicationData, status: "submitted" } },
          "Application created successfully"
        );
      }

      if (user.isTenant) {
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
