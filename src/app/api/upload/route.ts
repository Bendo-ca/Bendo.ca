/**
 * PropertyPro - File Upload API Route
 * Handle file uploads for avatars, logos, and documents
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import {
  withPermissionAndDB,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
} from "@/lib/api-utils";
import { deleteFromR2, uploadToR2, validateR2Config } from "@/lib/r2-server";
import { extractObjectKey } from "@/lib/r2";
import { Document, User } from "@/models";

// File upload configuration
const UPLOAD_CONFIG = {
  maxFileSize: 10 * 1024 * 1024, // 10MB
  allowedImageTypes: [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/svg+xml",
  ],
  allowedDocumentTypes: [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
};

/**
 * Validate file type and size
 */
function validateFile(
  file: File,
  uploadType: string
): { isValid: boolean; error?: string } {
  // Check file size
  if (file.size > UPLOAD_CONFIG.maxFileSize) {
    return {
      isValid: false,
      error: `File size exceeds ${
        UPLOAD_CONFIG.maxFileSize / 1024 / 1024
      }MB limit`,
    };
  }

  // Check file type based on upload type
  const allowedTypes =
    uploadType === "document"
      ? [
          ...UPLOAD_CONFIG.allowedImageTypes,
          ...UPLOAD_CONFIG.allowedDocumentTypes,
        ]
      : UPLOAD_CONFIG.allowedImageTypes;

  if (!allowedTypes.includes(file.type)) {
    return {
      isValid: false,
      error: `File type ${file.type} is not allowed`,
    };
  }

  return { isValid: true };
}

async function canDeleteOwnedUpload(user: any, fileUrl: string): Promise<boolean> {
  const mongoose = (await import("mongoose")).default;
  if (mongoose.connection.readyState !== 1) {
    const { mysqlQuery } = await import("@/lib/auth-sql");
    const userRows = await mysqlQuery<any[]>(
      "SELECT avatar FROM users WHERE id = ? LIMIT 1",
      [user.id]
    );
    if (userRows.length && userRows[0].avatar === fileUrl) return true;
    const docRows = await mysqlQuery<any[]>(
      "SELECT uploadedBy FROM documents WHERE fileUrl = ? LIMIT 1",
      [fileUrl]
    );
    if (docRows.length && String(docRows[0].uploadedBy) === String(user.id)) return true;
    return Boolean(user.isCompanyStaff && user.permissions?.includes("document_management"));
  }

  const currentUser = await User.findById(user.id).select("avatar").lean();
  if (currentUser?.avatar === fileUrl) return true;

  const objectKey = isR2FileUrl(fileUrl) ? extractR2ObjectKey(fileUrl) : null;
  if (
    objectKey &&
    (objectKey.startsWith(`PropertyPro/users/${user.id}/images/`) ||
      (user.permissions?.includes("document_management") &&
        objectKey.includes(`/${user.id}/`)))
  ) {
    return true;
  }
  const documentQuery = objectKey
    ? { r2ObjectKey: objectKey }
    : { fileUrl };
  const document = await Document.findOne(documentQuery)
    .select("uploadedBy")
    .lean();
  if (!document) return false;

  return (
    document.uploadedBy?.toString() === user.id ||
    (user.isCompanyStaff && user.permissions?.includes("document_management"))
  );
}

async function deleteOwnedUpload(user: any, fileUrl: string): Promise<void> {
  if (!(await canDeleteOwnedUpload(user, fileUrl))) {
    throw new Error("You do not own this upload");
  }

  if (isR2FileUrl(fileUrl)) {
    const objectKey = extractR2ObjectKey(fileUrl);
    if (!objectKey) throw new Error("Invalid R2 object URL");
    await deleteFromR2(objectKey);
    return;
  }

  // Legacy local assets are intentionally not deleted here; keeping filesystem
  // access out of this public route removes path-traversal risk entirely.
}

function extractR2ObjectKey(url: string): string | null {
  const extracted = extractObjectKey(url);
  if (extracted) return extracted;

  try {
    const publicUrl = process.env.R2_PUBLIC_URL || "";
    if (!publicUrl || !url.includes(publicUrl)) return null;
    const urlObj = new URL(url);
    const key = urlObj.pathname.startsWith("/")
      ? urlObj.pathname.slice(1)
      : urlObj.pathname;
    return key || null;
  } catch {
    return null;
  }
}

function isR2FileUrl(url: string): boolean {
  const publicUrl =
    process.env.R2_PUBLIC_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_URL || "";
  return (
    (publicUrl.length > 0 && url.includes(publicUrl)) ||
    url.includes("r2.cloudflarestorage.com")
  );
}

// ============================================================================
// POST /api/upload - Upload files
// ============================================================================
export const POST = withPermissionAndDB([
  "profile_management",
  "document_management",
])(async (user: any, request: NextRequest) => {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;
    const uploadType = formData.get("type") as string;
    const oldFileUrl = formData.get("oldFileUrl") as string;
    const folder = (formData.get("folder") as string) || "";

    if (!file) {
      return createErrorResponse("No file provided", 400);
    }

    if (!uploadType) {
      return createErrorResponse("Upload type is required", 400);
    }

    // Validate upload type
    const validTypes = ["avatar", "logo", "favicon", "document"];
    if (!validTypes.includes(uploadType)) {
      return createErrorResponse("Invalid upload type", 400);
    }

    if (
      (uploadType === "logo" || uploadType === "favicon") &&
      !user.isAdmin
    ) {
      return createErrorResponse("Administrator access required", 403);
    }
    if (
      uploadType === "document" &&
      !user.permissions?.includes("document_management")
    ) {
      return createErrorResponse(
        "Use the tenant document upload workflow for private documents",
        403
      );
    }

    // Validate file
    const validation = validateFile(file, uploadType);
    if (!validation.isValid) {
      return createErrorResponse(validation.error!, 400);
    }

    const r2Validation = validateR2Config();
    if (!r2Validation.isValid) {
      return createErrorResponse(
        `R2 storage is not configured. ${r2Validation.errors.join(", ")}`,
        500
      );
    }

    const requestedFolder = folder.trim();
    const safeFolder =
      uploadType === "avatar"
        ? `PropertyPro/users/${user.id}/images`
        : uploadType === "document"
        ? (
        user.isCompanyStaff &&
        requestedFolder.startsWith("PropertyPro/") &&
        !requestedFolder.includes("..")
          ? requestedFolder
              .replace(/\/+$/, "")
              .concat(`/${user.id}`)
          : `PropertyPro/uploads/documents/${user.id}`
          )
        : `PropertyPro/branding/${uploadType}s`;
    const uploadResult = await uploadToR2(file, {
      folder: safeFolder,
      quality: 85,
    });

    if (!uploadResult.success || !uploadResult.url) {
      return createErrorResponse(uploadResult.error || "R2 upload failed", 500);
    }

    if (oldFileUrl) {
      await deleteOwnedUpload(user, oldFileUrl);
    }

    return createSuccessResponse({
      url: uploadResult.url,
      filename: uploadResult.objectKey?.split("/").pop() || "",
      objectKey: uploadResult.objectKey,
      originalName: file.name,
      size: uploadResult.bytes ?? file.size,
      type: file.type,
      uploadType,
      storage: "r2",
      message: "File uploaded successfully",
    });
  } catch (error) {
    console.error("Upload error:", error);
    return handleApiError(error);
  }
});

// ============================================================================
// DELETE /api/upload - Delete files
// ============================================================================
export const DELETE = withPermissionAndDB([
  "profile_management",
  "document_management",
])(async (user: any, request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const fileUrl = searchParams.get("url");

    if (!fileUrl) {
      return createErrorResponse("File URL is required", 400);
    }

    await deleteOwnedUpload(user, fileUrl);

    return createSuccessResponse({
      message: "File deleted successfully",
    });
  } catch (error) {
    console.error("Delete error:", error);
    return handleApiError(error);
  }
});

// ============================================================================
// GET /api/upload - Get upload configuration
// ============================================================================
export async function GET() {
  try {
    return createSuccessResponse({
      maxFileSize: UPLOAD_CONFIG.maxFileSize,
      allowedImageTypes: UPLOAD_CONFIG.allowedImageTypes,
      allowedDocumentTypes: UPLOAD_CONFIG.allowedDocumentTypes,
    });
  } catch (error) {
    console.error("Get upload config error:", error);
    return handleApiError(error);
  }
}
