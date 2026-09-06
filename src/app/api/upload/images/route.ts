/**
 * PropertyPro - Image Upload API
 * Handle image uploads to R2 for properties and other features
 */

import { NextRequest, NextResponse } from "next/server";
import { saveUpload } from "@/lib/storage";
import { validateImageFile } from "@/lib/r2";
import { getStorageConfig } from "@/lib/services/storage-config.service";
import { withPermissionAndDB } from "@/lib/api-utils";

export const POST = withPermissionAndDB([
  "profile_management",
  "property_create",
  "property_edit",
])(async (user: any, request: NextRequest) => {
  try {
    const storageConfig = await getStorageConfig();

    // Parse form data
    const formData = await request.formData();
    const files = formData.getAll("files") as File[];
    const requestedFolder =
      (formData.get("folder") as string) || "PropertyPro/properties";
    const folder =
      user.isCompanyStaff &&
      requestedFolder.startsWith("PropertyPro/") &&
      !requestedFolder.includes("..")
        ? requestedFolder
        : `PropertyPro/users/${user.id}/images`;

    if (!files || files.length === 0) {
      return NextResponse.json({ error: "No files provided" }, { status: 400 });
    }

    // Validate files
    const validationErrors: string[] = [];
    files.forEach((file, index) => {
      const validation = validateImageFile(file);
      if (!validation.isValid) {
        console.error(`File validation failed for file ${index + 1}:`, {
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
          error: validation.error,
        });
        validationErrors.push(`File ${index + 1}: ${validation.error}`);
      }
    });

    if (validationErrors.length > 0) {
      return NextResponse.json(
        { error: "Validation failed", details: validationErrors },
        { status: 400 }
      );
    }

    // Upload files through the storage service (routes to R2 if configured, else local disk)
    const results: Array<{
      success: boolean;
      url?: string;
      objectKey?: string;
      width?: number;
      height?: number;
      format?: string;
      bytes?: number;
      error?: string;
    }> = [];

    for (const file of files) {
      try {
        const uploadResult = await saveUpload(file, storageConfig, {
          r2Folder: folder,
        });
        results.push({
          success: true,
          url: uploadResult.url,
          objectKey: uploadResult.objectKey,
          width: uploadResult.width,
          height: uploadResult.height,
          format: uploadResult.mimeType?.split("/")[1] || "jpeg",
          bytes: uploadResult.size,
        });
      } catch (err: any) {
        console.error("Single image upload failed:", err);
        results.push({
          success: false,
          error: err?.message || "Upload failed",
        });
      }
    }

    // Check for upload errors
    const errors = results.filter((result) => !result.success);
    if (errors.length > 0 && errors.length === files.length) {
      return NextResponse.json(
        {
          error: "All uploads failed",
          details: errors.map((e) => e.error),
          partialResults: results,
        },
        { status: 500 }
      );
    }

    // Return successful results
    const successResults = results
      .filter((result) => result.success)
      .map((result) => ({
        url: result.url!,
        publicId: result.objectKey || `img-${Date.now()}`,
        width: result.width,
        height: result.height,
        format: result.format,
        bytes: result.bytes,
      }));

    const response = NextResponse.json({
      success: true,
      images: successResults,
      count: successResults.length,
    });

    // Add CORS headers for production
    response.headers.set("Access-Control-Allow-Credentials", "true");

    return response;
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      {
        error: "Internal server error",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
});

// Handle OPTIONS request for CORS
export async function OPTIONS(request: NextRequest) {
  const origin = request.headers.get("origin") || "*";

  return new NextResponse(null, {
    status: 200,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Cookie",
      "Access-Control-Allow-Credentials": "true",
    },
  });
}
