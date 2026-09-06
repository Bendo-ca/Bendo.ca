/**
 * PropertyPro - Media Library API
 *
 * GET    /api/media                     - browse every file in storage (R2 +
 *                                          local), searchable/filterable/paginated
 * POST   /api/media                     - upload files to the active provider
 * DELETE /api/media?provider=&key=      - remove a file from storage
 *
 * Admin-only (system_settings). The library lists objects physically present in
 * the storage backend(s), so media uploaded anywhere in the app (property
 * photos, branding, avatars, direct uploads) all show up. Records in the Media
 * collection enrich matching files with their original name + uploader.
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import mongoose from "mongoose";
import {
  AuthenticatedAccessUser,
  withPermissionAndDB,
  createSuccessResponse,
  createErrorResponse,
  createPaginationInfo,
  handleApiError,
} from "@/lib/api-utils";
import Media from "@/models/Media";
import {
  saveUpload,
  removeUpload,
  listStoredMedia,
  type StoredMediaItem,
} from "@/lib/storage";
import { getStorageConfig } from "@/lib/services/storage-config.service";

// ============================================================================
// GET /api/media
// ============================================================================
export const GET = withPermissionAndDB("system_settings")(
  async (_user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const { searchParams } = new URL(request.url);
      const page = Math.max(parseInt(searchParams.get("page") || "1", 10), 1);
      const limit = Math.min(
        Math.max(parseInt(searchParams.get("limit") || "24", 10), 1),
        100
      );
      const search = (searchParams.get("search") || "").trim().toLowerCase();
      const type = searchParams.get("type") || "";
      const providerFilter = searchParams.get("provider") || "";

      const { items, truncated } = await listStoredMedia();

      // Filter
      let filtered = items;
      if (search) {
        filtered = filtered.filter(
          (m) =>
            m.filename.toLowerCase().includes(search) ||
            m.objectKey.toLowerCase().includes(search)
        );
      }
      if (type === "image" || type === "video" || type === "file") {
        filtered = filtered.filter((m) => m.type === type);
      }
      if (providerFilter === "cloudflare_r2" || providerFilter === "local") {
        filtered = filtered.filter((m) => m.provider === providerFilter);
      }

      // Sort newest first (nulls last).
      filtered.sort((a, b) => {
        const ta = a.lastModified ? Date.parse(a.lastModified) : 0;
        const tb = b.lastModified ? Date.parse(b.lastModified) : 0;
        return tb - ta;
      });

      const total = filtered.length;
      const start = (page - 1) * limit;
      const pageItems = filtered.slice(start, start + limit);

      // Enrich this page with Media-collection metadata (original name, uploader).
      const keys = pageItems.map((m) => m.objectKey);
      const mongoose = (await import("mongoose")).default;
      const records =
        keys.length && mongoose.connection.readyState === 1
          ? await Media.find({ objectKey: { $in: keys } })
              .populate("uploadedBy", "name")
              .lean()
          : [];
      const recordByKey = new Map(
        records.map((r: any) => [r.objectKey, r])
      );

      const media = pageItems.map((m: StoredMediaItem) => {
        const rec: any = recordByKey.get(m.objectKey);
        return {
          id: `${m.provider}:${m.objectKey}`,
          filename: m.filename,
          originalName: rec?.originalName || m.filename,
          url: m.url,
          provider: m.provider,
          objectKey: m.objectKey,
          mimeType: m.mimeType,
          type: m.type,
          size: m.size,
          lastModified: m.lastModified,
          uploadedBy: rec?.uploadedBy?.name
            ? { id: String(rec.uploadedBy._id), name: rec.uploadedBy.name }
            : null,
        };
      });

      const config = await getStorageConfig();

      return createSuccessResponse(
        { media, activeProvider: config.provider, truncated },
        undefined,
        createPaginationInfo(page, limit, total)
      );
    } catch (error) {
      console.error("GET /api/media error:", error);
      return handleApiError(error);
    }
  }
);

// ============================================================================
// POST /api/media - upload files
// ============================================================================
export const POST = withPermissionAndDB("system_settings")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const formData = await request.formData();
      const single = formData.get("file");
      const many = formData.getAll("files");
      const files = [
        ...(single instanceof File ? [single] : []),
        ...many.filter((f): f is File => f instanceof File),
      ];

      if (files.length === 0) {
        return createErrorResponse("No files provided", 400);
      }

      const config = await getStorageConfig();
      const maxBytes = config.maxFileSizeMB * 1024 * 1024;

      let created = 0;
      let fellBackTo: "cloudflare_r2" | "local" | null = null;
      const errors: { filename: string; error: string }[] = [];

      for (const file of files) {
        try {
          if (file.size > maxBytes) {
            errors.push({
              filename: file.name,
              error: `Exceeds the ${config.maxFileSizeMB}MB limit`,
            });
            continue;
          }

          const result = await saveUpload(file, config);

          // A file landing on a provider other than the active one means the
          // active provider failed and the fallback kicked in.
          if (result.provider !== config.provider) {
            fellBackTo = result.provider;
          }

          if (mongoose.connection.readyState === 1) {
            await Media.create({
              filename: result.filename,
              originalName: result.originalName,
              url: result.url,
              provider: result.provider,
              objectKey: result.objectKey,
              mimeType: result.mimeType,
              size: result.size,
              width: result.width,
              height: result.height,
              uploadedBy: user.id,
            });
          }

          created += 1;
        } catch (err: any) {
          errors.push({
            filename: file.name,
            error: err?.message || "Upload failed",
          });
        }
      }

      if (created === 0) {
        return createErrorResponse(
          errors[0]?.error || "All uploads failed",
          400
        );
      }

      const providerLabel = (p: string) =>
        p === "cloudflare_r2" ? "Cloudflare R2" : "Local Storage";
      const notice = fellBackTo
        ? `${providerLabel(config.provider)} was unavailable — saved to ${providerLabel(fellBackTo)} instead.`
        : undefined;

      return createSuccessResponse(
        { count: created, notice, errors: errors.length ? errors : undefined },
        `${created} file${created > 1 ? "s" : ""} uploaded`
      );
    } catch (error) {
      console.error("POST /api/media error:", error);
      return handleApiError(error);
    }
  }
);

// ============================================================================
// DELETE /api/media?provider=&key=
// ============================================================================
export const DELETE = withPermissionAndDB("system_settings")(
  async (_user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const { searchParams } = new URL(request.url);
      const provider = searchParams.get("provider");
      const objectKey = searchParams.get("key");

      if (provider !== "cloudflare_r2" && provider !== "local") {
        return createErrorResponse("Invalid or missing provider", 400);
      }
      if (!objectKey) {
        return createErrorResponse("Missing file key", 400);
      }

      // Remove the underlying file, then drop any matching Media record.
      await removeUpload(provider, objectKey);
      if (mongoose.connection.readyState === 1) {
        await Media.deleteMany({ objectKey });
      }

      return createSuccessResponse({ objectKey }, "File deleted");
    } catch (error) {
      console.error("DELETE /api/media error:", error);
      return handleApiError(error);
    }
  }
);
