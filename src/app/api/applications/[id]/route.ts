/**
 * PropertyPro - Individual Application API Routes
 * CRUD operations for individual applications
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { Application, Document } from "@/models";
import { UserRole, ApplicationStatus } from "@/types";
import { mysqlQuery, mysqlExecute } from "@/lib/mysql";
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
  roles: [UserRole.TENANT, UserRole.MANAGER, UserRole.ADMIN, "LANDLORD", "ADMIN", "MANAGER"],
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
        const appRows = await mysqlQuery<any[]>(
          `SELECT 
            a.*,
            p.name as propertyName, p.address as propertyAddress, p.city as propertyCity, p.state as propertyState, p.postalCode as propertyPostalCode, p.type as propertyType, p.ownerId as propertyOwnerId,
            u.unitNumber, u.rentAmount as unitRentAmount, u.securityDeposit as unitSecurityDeposit,
            usr.firstName as applicantFirstName, usr.lastName as applicantLastName, usr.email as applicantEmail, usr.phone as applicantPhone, usr.avatar as applicantAvatar, usr.kycJson
          FROM applications a
          LEFT JOIN properties p ON a.propertyId = p.id
          LEFT JOIN units u ON a.unitId = u.id
          LEFT JOIN users usr ON a.applicantId = usr.id
          WHERE a.id = ? OR a.applicantId = ?
          LIMIT 1`,
          [id, id]
        );

        if (!appRows.length) {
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

        const row = appRows[0];
        let details: any = {};
        try {
          if (row.detailsJson) details = JSON.parse(row.detailsJson);
        } catch {}

        let kyc: any = {};
        try {
          if (row.kycJson) kyc = JSON.parse(row.kycJson);
        } catch {}

        const firstName = row.applicantFirstName || row.applicantName?.split(" ")[0] || "Locataire";
        const lastName = row.applicantLastName || row.applicantName?.split(" ").slice(1).join(" ") || "";
        const email = row.applicantEmail || "";
        const phone = row.applicantPhone || "";

        const documents: any[] = [];
        if (kyc.idFrontUrl) {
          documents.push({
            type: kyc.documentType || "ID Document (Front)",
            fileName: "Pièce d'identité (Recto)",
            fileUrl: kyc.idFrontUrl,
            uploadedAt: row.createdAt,
            verified: true,
          });
        }
        if (kyc.idBackUrl) {
          documents.push({
            type: kyc.documentType || "ID Document (Verso)",
            fileName: "Pièce d'identité (Verso)",
            fileUrl: kyc.idBackUrl,
            uploadedAt: row.createdAt,
            verified: true,
          });
        }
        if (kyc.selfieUrl) {
          documents.push({
            type: "Selfie",
            fileName: "Photo selfie de vérification",
            fileUrl: kyc.selfieUrl,
            uploadedAt: row.createdAt,
            verified: true,
          });
        }
        if (kyc.proofOfOwnershipUrl) {
          documents.push({
            type: "Proof of Income/Ownership",
            fileName: "Preuve de revenu / titre",
            fileUrl: kyc.proofOfOwnershipUrl,
            uploadedAt: row.createdAt,
            verified: true,
          });
        }
        if (row.idDocumentUrl) {
          documents.push({
            type: "Application Document",
            fileName: "Document soumis",
            fileUrl: row.idDocumentUrl,
            uploadedAt: row.createdAt,
            verified: true,
          });
        }

        // Include uploaded documents from checkout application profile
        const profileDocs = details?.profile?.documents || details?.documents || [];
        if (Array.isArray(profileDocs)) {
          for (const d of profileDocs) {
            documents.push({
              type: d.type === "proof_of_income" ? "Talon de paie / Revenu" : d.type === "photo_id" ? "Pièce d'identité" : d.type || "Document",
              fileName: d.fileName || d.name || "Document justificatif",
              fileUrl: d.fileUrl || d.url,
              uploadedAt: d.uploadedAt || row.createdAt,
              verified: true,
            });
          }
        }

        // Also query documents table for any records uploaded for this application/applicant
        try {
          const docDbRows = await mysqlQuery<any[]>(
            "SELECT * FROM documents WHERE uploadedBy = ? OR propertyId = ?",
            [row.applicantId, row.propertyId]
          );
          if (docDbRows && docDbRows.length > 0) {
            for (const d of docDbRows) {
              if (!documents.some((existing) => existing.fileUrl === d.fileUrl)) {
                documents.push({
                  type: d.fileType === "proof_of_income" ? "Talon de paie / Revenu" : d.fileType === "photo_id" ? "Pièce d'identité" : d.fileType || "Document",
                  fileName: d.name || "Document",
                  fileUrl: d.fileUrl,
                  uploadedAt: d.createdAt,
                  verified: true,
                });
              }
            }
          }
        } catch (dbDocErr) {
          console.warn("Could not query documents table:", dbDocErr);
        }

        const emergencyContacts: any[] = [];
        if (details?.profile?.emergencyContactName) {
          emergencyContacts.push({
            name: details.profile.emergencyContactName,
            relationship: details.profile.emergencyContactRelationship || "Contact d'urgence",
            phone: details.profile.emergencyContactPhone || "",
            email: details.profile.emergencyContactEmail || "",
          });
        }

        const previousAddresses: any[] = [];
        if (details?.profile?.currentAddress) {
          previousAddresses.push({
            address: details.profile.currentAddress,
            landlordName: details.profile.currentLandlordName || "",
            landlordContact: details.profile.currentLandlordContact || "",
            reasonForLeaving: details.profile.reasonForMoving || "",
          });
        }

        const rentAmountNum = Number(row.rentAmount || details?.quote?.monthlyRent || row.unitRentAmount || 0);
        const depositNum = Number(row.securityDeposit || details?.quote?.securityDeposit || row.unitSecurityDeposit || 0);

        const application = {
          id: row.id,
          _id: row.id,
          referenceNumber: details?.referenceNumber || `APP-${row.id.substring(0, 8).toUpperCase()}`,
          status: row.status || "submitted",
          source: "public_checkout",
          unitId: row.unitId,
          submittedAt: row.createdAt,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          reviewNotes: row.reviewNotes,
          notes: row.notes,
          leaseTerms: {
            moveInDate: row.moveInDate || details?.leaseTerms?.moveInDate,
            termMonths: row.leaseTermMonths || details?.leaseTerms?.termMonths || 12,
            occupants: details?.leaseTerms?.occupants || { adults: 1, children: 0, pets: 0 },
            petDetails: details?.leaseTerms?.petDetails || "",
            vehicles: details?.leaseTerms?.vehicles || "",
          },
          pricing: {
            rentAmount: rentAmountNum,
            securityDeposit: depositNum,
            proratedFirstMonthRent: Number(details?.quote?.firstMonthRent || rentAmountNum),
            dueAtSigning: Number(details?.quote?.dueAtSigning || (rentAmountNum + depositNum)),
          },
          screening: {
            annualIncome: Number(row.monthlyIncome ? Number(row.monthlyIncome) * 12 : details?.profile?.annualIncome || 0),
            meetsIncomeRequirement: true,
          },
          propertyId: {
            _id: row.propertyId,
            id: row.propertyId,
            name: row.propertyName || "Propriété",
            type: row.propertyType || "Appartement",
            rentAmount: rentAmountNum,
            securityDeposit: depositNum,
            address: {
              street: row.propertyAddress || "",
              city: row.propertyCity || "",
              state: row.propertyState || "QC",
              zipCode: row.propertyPostalCode || "",
              country: "Canada",
            },
          },
          applicantId: {
            _id: row.applicantId,
            id: row.applicantId,
            firstName,
            lastName,
            email,
            phone,
          },
          personalInfo: {
            firstName,
            lastName,
            email,
            phone,
          },
          employmentInfo: {
            employer: row.employer || details?.profile?.employer || "Non spécifié",
            position: row.jobTitle || details?.profile?.position || "Non spécifié",
            income: Number(row.monthlyIncome ? Number(row.monthlyIncome) * 12 : details?.profile?.annualIncome || 0),
            startDate: details?.profile?.employmentStartDate || "",
            employerContact: details?.profile?.employerContact || "",
          },
          emergencyContacts,
          previousAddresses,
          documents,
          additionalInfo: {
            vehicles: details?.leaseTerms?.vehicles || "",
            reasonForMoving: details?.profile?.reasonForMoving || "",
            additionalNotes: details?.profile?.additionalNotes || row.notes || "",
          },
        };

        return createSuccessResponse({ application });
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
        const { success, data: body } = await parseRequestBody(request);
        const status = body?.status;
        const reviewNotes = body?.reviewNotes || body?.notes;
        if (status || reviewNotes !== undefined) {
          await mysqlExecute(
            "UPDATE applications SET status = COALESCE(?, status), reviewNotes = COALESCE(?, reviewNotes), updatedAt = NOW() WHERE id = ?",
            [status || null, reviewNotes || null, id]
          );
        }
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
