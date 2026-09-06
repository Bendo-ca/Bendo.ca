/**
 * PropertyPro - Document Upload API
 * API endpoint for uploading tenant documents to R2
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { Document } from "@/models";
import { UserRole } from "@/types";
import {
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { uploadToR2 } from "@/lib/r2-server";
import { getStorageConfig } from "@/lib/services/storage-config.service";
import { toSafeDocumentView } from "@/lib/documents/document-view";

type AuthUser = {
  id: string;
  email: string;
  role: UserRole;
  isActive: boolean;
};

// ============================================================================
// POST /api/tenant/documents/upload - Upload documents
// ============================================================================

export const POST = withPermissionAndDB("document_access")(
  async (user: AuthUser, request: NextRequest) => {
    try {
      const canonicalTenantId = user.id;

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const formData = await request.formData();
        const files = formData.getAll("files") as File[];
        const type = (formData.get("type") as string) || "other";

        if (files.length === 0) {
          return createErrorResponse("No files provided", 400);
        }

        const { mysqlExecute } = await import("@/lib/auth-sql");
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
            "INSERT INTO documents (id, name, fileUrl, fileType, fileSize, uploadedBy, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())",
            [docId, file.name, fileUrl, file.type, file.size, user.id]
          );

          uploadedDocuments.push({
            id: docId,
            _id: docId,
            name: file.name,
            fileUrl,
            fileType: file.type,
            fileSize: file.size,
            uploadedBy: user.id,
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

      // Tenant legal documents are private, so they always go to R2 (the
      // private-capable backend) using the DB-first resolved credentials — not
      // env-only, and never the public local media folder. Resolve once here.
      const storageConfig = await getStorageConfig();
      if (!storageConfig.r2.configured) {
        return createErrorResponse(
          "Private document storage is not configured. Add Cloudflare R2 credentials in Settings → Storage (or the R2_* environment variables).",
          500
        );
      }

      const formData = await request.formData();
      const files = formData.getAll("files") as File[];
      const type = (formData.get("type") as string) || "other";
      const category = (formData.get("category") as string) || "general";
      const description = (formData.get("description") as string) || "";
      const tagsString = (formData.get("tags") as string) || "";

      if (files.length === 0) {
        return createErrorResponse("No files provided", 400);
      }

      // Validate file types and sizes
      const allowedTypes = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "text/plain",
      ];

      const maxFileSize = 10 * 1024 * 1024; // 10MB
      const maxFiles = 10;

      if (files.length > maxFiles) {
        return createErrorResponse(`Maximum ${maxFiles} files allowed`, 400);
      }

      for (const file of files) {
        if (!allowedTypes.includes(file.type)) {
          return createErrorResponse(
            `File type ${file.type} not allowed. Allowed types: PDF, DOC, DOCX, JPG, PNG, WEBP, TXT`,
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

      const uploadedDocuments = [];
      const failedFiles: string[] = [];

      // Upload each file
      for (const file of files) {
        try {
          let uploadResult: {
            url?: string;
            objectKey?: string;
            success: boolean;
            error?: string;
          };

          uploadResult = await uploadToR2(
            file,
            {
              folder: `PropertyPro/tenant-documents/${canonicalTenantId}`,
              quality: 85,
            },
            storageConfig.r2
          );

          if (!uploadResult.success || !uploadResult.objectKey) {
            throw new Error(uploadResult.error || "R2 upload failed");
          }

          // Create document record
          const document = new Document({
            name: file.name,
            description: description || `${type} document`,
            type,
            category,
            fileUrl: "/pending-private-document",
            fileSize: file.size,
            mimeType: file.type,
            uploadedBy: user.id,
            tenantId: canonicalTenantId,
            tags,
            status: "active",
            isRequired: false,
            r2ObjectKey: uploadResult.objectKey,
          });
          document.fileUrl = `/api/tenant/documents/${document._id}/download`;

          await document.save();

          // Populate the response
          await document.populate("uploadedBy", "firstName lastName");

          uploadedDocuments.push(toSafeDocumentView(document));
        } catch (uploadError) {
          console.error(`Failed to upload ${file.name}:`, uploadError);
          failedFiles.push(file.name);
          // Continue processing remaining files
        }
      }

      if (uploadedDocuments.length === 0) {
        return createErrorResponse("Failed to upload any documents", 500);
      }

      const response = createSuccessResponse(
        {
          documents: uploadedDocuments,
          uploaded: uploadedDocuments.length,
          total: files.length,
          failed: failedFiles,
        },
        `Successfully uploaded ${uploadedDocuments.length} of ${files.length} documents`
      );

      if (failedFiles.length > 0) {
        const truncatedList = failedFiles.slice(0, 5).join(", ");
        const suffix = failedFiles.length > 5 ? "…" : "";
        response.headers.set(
          "x-propertypro-warning",
          `Failed to upload: ${truncatedList}${suffix}`
        );
      }

      return response;
    } catch (error) {
      return handleApiError(error);
    }
  }
);
