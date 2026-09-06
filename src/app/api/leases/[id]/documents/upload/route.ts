/**
 * PropertyPro - Lease Document Upload API
 * API endpoint for uploading documents specifically for leases to R2
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Document, Lease } from "@/models";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  isValidObjectId,
  withAccessAndDB,
} from "@/lib/api-utils";
import {
  deleteFromR2,
  uploadToR2,
  validateR2Config,
} from "@/lib/r2-server";
import {
  LEASE_DOCUMENT_UPLOAD_ACCESS,
  isLeaseTenantUser,
} from "@/lib/lease-access";
import { toSafeDocumentView } from "@/lib/documents/document-view";

const r2ConfigValidation = validateR2Config();

// ============================================================================
// POST /api/leases/[id]/documents/upload - Upload documents for a lease
// ============================================================================

export const POST = withAccessAndDB(LEASE_DOCUMENT_UPLOAD_ACCESS)(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

    if (!isValidObjectId(id)) {
      return createErrorResponse("Invalid lease ID", 400);
    }

    const mongoose = (await import("mongoose")).default;
    if (mongoose.connection.readyState !== 1) {
      const { mysqlQuery, mysqlExecute } = await import("@/lib/auth-sql");
      const leases = await mysqlQuery<any[]>(
        "SELECT * FROM leases WHERE id = ? LIMIT 1",
        [id]
      );
      if (!leases.length) {
        return createErrorResponse("Lease not found", 404);
      }
      const lease = leases[0];
      const formData = await request.formData();
      const files = formData.getAll("files") as File[];
      if (files.length === 0) {
        return createErrorResponse("No files provided", 400);
      }

      const fs = await import("fs/promises");
      const path = await import("path");
      const uploadDir = path.join(
        process.cwd(),
        "public",
        "uploads",
        "documents"
      );
      await fs.mkdir(uploadDir, { recursive: true });

      const uploadedDocuments = [];
      for (const file of files) {
        const docId = crypto.randomUUID();
        const ext = path.extname(file.name) || ".dat";
        const filename = `${docId}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
        const filepath = path.join(uploadDir, filename);
        const bytes = await file.arrayBuffer();
        await fs.writeFile(filepath, Buffer.from(bytes));
        const fileUrl = `/uploads/documents/${filename}`;

        await mysqlExecute(
          "INSERT INTO documents (id, name, fileUrl, fileType, fileSize, uploadedBy, propertyId, leaseId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())",
          [
            docId,
            file.name,
            fileUrl,
            file.type,
            file.size,
            user.id,
            lease.propertyId,
            id,
          ]
        );

        uploadedDocuments.push({
          id: docId,
          _id: docId,
          name: file.name,
          fileUrl,
          fileType: file.type,
          fileSize: file.size,
          uploadedBy: user.id,
          propertyId: lease.propertyId,
          leaseId: id,
          status: "active",
          createdAt: new Date(),
        });
      }

      return createSuccessResponse(
        {
          documents: uploadedDocuments,
          uploaded: uploadedDocuments.length,
          total: files.length,
          failed: [],
        },
        `Successfully uploaded ${uploadedDocuments.length} documents`
      );
    }

    // Ensure R2 is configured
    if (!r2ConfigValidation.isValid) {
      return createErrorResponse(
        `R2 storage is not configured. ${r2ConfigValidation.errors.join(", ")}`,
        500
      );
    }

    // Find the lease
    const lease = await Lease.findOne({ _id: id, deletedAt: null });
    if (!lease) {
      return createErrorResponse("Lease not found", 404);
    }

    // Check permissions - tenants can only upload to their own leases
    if (user.isTenant && !isLeaseTenantUser(user, lease)) {
      return createErrorResponse("Access denied", 403);
    }

    const formData = await request.formData();
    const files = formData.getAll("files") as File[];
    const incomingType = (formData.get("type") as string) || "lease";
    const incomingCategory = (formData.get("category") as string) || "lease";
    const description = (formData.get("description") as string) || "";
    const tagsString = (formData.get("tags") as string) || "";

    // Sanitize document type/category to match model enums
    const allowedDocTypes = [
      "lease",
      "receipt",
      "notice",
      "insurance",
      "identification",
      "income",
      "maintenance",
      "inspection",
      "other",
    ];
    const allowedDocCategories = [
      "lease",
      "payments",
      "maintenance",
      "insurance",
      "identification",
      "notices",
      "general",
    ];

    const type = allowedDocTypes.includes(incomingType)
      ? incomingType
      : "lease";
    const category = allowedDocCategories.includes(incomingCategory)
      ? incomingCategory
      : "lease";

    if (files.length === 0) {
      return createErrorResponse("No files provided", 400);
    }

    // Validate file types and sizes - Support PDFs and images
    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
      "image/avif",
    ];

    const maxFileSize = 10 * 1024 * 1024; // 10MB
    const maxFiles = 10;

    const canonicalDocumentCount = await Document.countDocuments({
      leaseId: lease._id,
      deletedAt: null,
    });
    const existingDocumentCount = Math.max(
      lease.documents?.length ?? 0,
      canonicalDocumentCount
    );

    if (files.length > maxFiles - existingDocumentCount) {
      return createErrorResponse(
        `This lease can have at most ${maxFiles} documents (${existingDocumentCount} already attached)`,
        409
      );
    }

    for (const file of files) {
      if (!allowedTypes.includes(file.type)) {
        return createErrorResponse(
          `File type not allowed. Allowed types: PDF, PNG, JPG, JPEG, WEBP, AVIF. Received: ${file.type}`,
          400
        );
      }

      if (file.size > maxFileSize) {
        return createErrorResponse(
          `File ${file.name} exceeds maximum size of 10MB`,
          400
        );
      }
    }

    // Parse tags
    const tags = tagsString
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0);

    const uploadedDocuments: Array<InstanceType<typeof Document>> = [];
    const uploadedObjectKeys: string[] = [];
    const documentUrls: string[] = [];

    try {
      // Upload each file. If any step fails, every object and database row
      // created by this request is rolled back below.
      for (const file of files) {
        let uploadResult: {
          url?: string;
          objectKey?: string;
          success: boolean;
          error?: string;
        };

        if (r2ConfigValidation.isValid) {
          // Upload to R2
          uploadResult = await uploadToR2(file, {
            folder: `PropertyPro/lease-documents/${lease._id}`,
            quality: 85,
          });

          if (!uploadResult.success || !uploadResult.url) {
            throw new Error(uploadResult.error || "R2 upload failed");
          }
          if (uploadResult.objectKey) {
            uploadedObjectKeys.push(uploadResult.objectKey);
          }
        } else {
          return createErrorResponse(
            `R2 storage is not configured. ${r2ConfigValidation.errors.join(
              ", "
            )}`,
            500
          );
        }

        // Create document record
        const document = new Document({
          name: file.name,
          description: description || `${type} document for lease`,
          type,
          category,
          fileUrl: "/pending-private-document",
          fileSize: file.size,
          mimeType: file.type,
          uploadedBy: user.id,
          leaseId: lease._id,
          propertyId: lease.propertyId,
          tenantId: lease.tenantId,
          tags,
          status: "active",
          isRequired: false,
          r2ObjectKey: uploadResult.objectKey,
        });
        document.fileUrl = `/api/tenant/documents/${document._id}/download`;

        await document.save();

        // Populate the response
        await document.populate("uploadedBy", "firstName lastName");

        uploadedDocuments.push(document);
        documentUrls.push(document.fileUrl);
      }

      // Atomically enforce the total cap so concurrent upload requests cannot
      // both pass the preflight count and overfill the lease mirror.
      const linked = await Lease.updateOne(
        {
          _id: lease._id,
          $expr: {
            $lte: [
              { $size: { $ifNull: ["$documents", []] } },
              maxFiles - documentUrls.length,
            ],
          },
        },
        { $push: { documents: { $each: documentUrls } } }
      );
      if (linked.modifiedCount !== 1) {
        throw new Error(
          "Document limit changed during upload; refresh and try again"
        );
      }

      lease.documents = [...(lease.documents || []), ...documentUrls];

      return createSuccessResponse(
        {
          message: `Successfully uploaded ${uploadedDocuments.length} document(s)`,
          documents: uploadedDocuments.map(toSafeDocumentView),
          lease: {
            id: lease._id,
            documents: lease.documents,
          },
        },
        "Lease documents uploaded successfully"
      );
    } catch (uploadError) {
      await Promise.allSettled(
        uploadedObjectKeys.map((objectKey) => deleteFromR2(objectKey))
      );
      if (uploadedDocuments.length > 0) {
        await Document.deleteMany({
          _id: { $in: uploadedDocuments.map((document) => document._id) },
        });
      }

      return createErrorResponse(
        `Lease document upload failed: ${
          uploadError instanceof Error ? uploadError.message : "Unknown error"
        }`,
        500
      );
    }
    } catch (error) {
      return handleApiError(error);
    }
  }
);
