/**
 * PropertyPro - Storage Service (provider router)
 *
 * A thin abstraction over the two supported file-storage backends. It resolves
 * the active provider from settings (DB-first, env fallback) and routes each
 * upload/delete to Cloudflare R2 or the local disk accordingly. The Media
 * library and any future consumers should go through this module rather than
 * touching `r2-server` / `local` directly.
 */

import { uploadToR2, deleteFromR2, listR2Objects } from "@/lib/r2-server";
import {
  saveLocalFile,
  deleteLocalFile,
  listLocalObjects,
} from "@/lib/storage/local";
import {
  getStorageConfig,
  type StorageProvider,
  type ResolvedR2Config,
} from "@/lib/services/storage-config.service";

/** Object folder used for R2 media uploads. */
const R2_MEDIA_FOLDER = "PropertyPro/media";

export interface StorageUploadResult {
  provider: StorageProvider;
  /** Absolute URL (R2) or root-relative path (local, e.g. `/uploads/...`). */
  url: string;
  /** Provider key used to delete the object later. */
  objectKey: string;
  originalName: string;
  filename: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
}

function r2Override(r2: ResolvedR2Config) {
  return {
    accountId: r2.accountId,
    accessKeyId: r2.accessKeyId,
    secretAccessKey: r2.secretAccessKey,
    bucketName: r2.bucketName,
    publicUrl: r2.publicUrl,
  };
}

/** Upload a file to one specific provider (throws on any failure). */
async function uploadToProvider(
  provider: StorageProvider,
  file: File,
  config: Awaited<ReturnType<typeof getStorageConfig>>,
  r2Folder?: string
): Promise<StorageUploadResult> {
  const mimeType = file.type || "application/octet-stream";

  if (provider === "cloudflare_r2") {
    if (!config.r2.configured) {
      throw new Error("Cloudflare R2 is not configured");
    }

    const result = await uploadToR2(
      file,
      { folder: r2Folder ?? R2_MEDIA_FOLDER, quality: 85 },
      r2Override(config.r2)
    );

    if (!result.success || !result.url || !result.objectKey) {
      throw new Error(result.error || "Cloudflare R2 upload failed");
    }

    return {
      provider: "cloudflare_r2",
      url: result.url,
      objectKey: result.objectKey,
      originalName: file.name,
      filename: result.objectKey.split("/").pop() || file.name,
      mimeType,
      size: result.bytes ?? file.size,
      width: result.width,
      height: result.height,
    };
  }

  const saved = await saveLocalFile(file, r2Folder);
  return {
    provider: "local",
    url: saved.url,
    objectKey: saved.objectKey,
    originalName: file.name,
    filename: saved.objectKey.split("/").pop() || file.name,
    mimeType,
    size: saved.size,
    width: saved.width,
    height: saved.height,
  };
}

/**
 * Upload a file with an active-first, fallback-second strategy:
 *   1. Try the currently-active provider.
 *   2. If that fails (misconfigured / network / disk error), automatically
 *      fall back to the other provider so the upload is never lost.
 *
 * Local disk is the fallback when R2 is active (it is always available); R2 is
 * the fallback when local is active, but only when R2 is configured. The
 * returned descriptor records which provider actually stored the file, so the
 * Media record + UI badge always reflect reality.
 */
export async function saveUpload(
  file: File,
  configOverride?: Awaited<ReturnType<typeof getStorageConfig>>,
  opts?: { r2Folder?: string }
): Promise<StorageUploadResult> {
  const config = configOverride ?? (await getStorageConfig());
  const primary = config.provider;
  const fallback: StorageProvider | null =
    primary === "cloudflare_r2"
      ? "local" // local disk is always available
      : config.r2.configured
      ? "cloudflare_r2"
      : null;

  try {
    return await uploadToProvider(primary, file, config, opts?.r2Folder);
  } catch (primaryErr) {
    if (!fallback) throw primaryErr;
    console.error(
      `saveUpload: active provider "${primary}" failed, falling back to "${fallback}":`,
      primaryErr
    );
    try {
      return await uploadToProvider(fallback, file, config, opts?.r2Folder);
    } catch (fallbackErr) {
      console.error(
        `saveUpload: fallback provider "${fallback}" also failed:`,
        fallbackErr
      );
      // Surface the primary error — that's the one the admin needs to fix.
      throw primaryErr;
    }
  }
}

export type MediaType = "image" | "video" | "file";

export interface StoredMediaItem {
  provider: StorageProvider;
  objectKey: string;
  url: string;
  filename: string;
  mimeType: string;
  type: MediaType;
  size: number;
  lastModified: string | null;
}

// The Media library ONLY ever reads objects under this bucket prefix — the
// app's own folder. Anything else in the bucket (e.g. "Codecanyon assets/",
// "Screenshot/", or other apps sharing the bucket) is never listed.
const R2_BROWSE_PREFIX = "PropertyPro/";

// R2 prefixes that hold private/sensitive files and must NOT be surfaced in the
// browsable media library (e.g. tenant legal documents).
const EXCLUDED_PREFIXES = ["PropertyPro/tenant-documents/"];

const EXT_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  svg: "image/svg+xml",
  bmp: "image/bmp",
  ico: "image/x-icon",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  avi: "video/x-msvideo",
  mkv: "video/x-matroska",
  m4v: "video/x-m4v",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
  zip: "application/zip",
};

function mimeFromKey(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase() || "";
  return EXT_MIME[ext] || "application/octet-stream";
}

function typeFromMime(mime: string): MediaType {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return "file";
}

function isExcluded(key: string): boolean {
  return EXCLUDED_PREFIXES.some((p) => key.startsWith(p));
}

/**
 * List every media object physically present in storage — R2 (when configured)
 * and the local disk — merged into one list. This is what powers the Media
 * library browser, so files uploaded by any part of the app (property photos,
 * branding, avatars, direct media uploads) all appear regardless of provider.
 */
export async function listStoredMedia(): Promise<{
  items: StoredMediaItem[];
  truncated: boolean;
}> {
  const config = await getStorageConfig();
  const items: StoredMediaItem[] = [];
  let truncated = false;

  // Cloudflare R2
  if (config.r2.configured) {
    try {
      const { objects, truncated: t } = await listR2Objects(
        { prefix: R2_BROWSE_PREFIX },
        r2Override(config.r2)
      );
      truncated = truncated || t;
      const publicUrl = config.r2.publicUrl.replace(/\/$/, "");
      for (const o of objects) {
        if (isExcluded(o.key)) continue;
        const mimeType = mimeFromKey(o.key);
        items.push({
          provider: "cloudflare_r2",
          objectKey: o.key,
          url: `${publicUrl}/${o.key}`,
          filename: o.key.split("/").pop() || o.key,
          mimeType,
          type: typeFromMime(mimeType),
          size: o.size,
          lastModified: o.lastModified ? o.lastModified.toISOString() : null,
        });
      }
    } catch (err) {
      console.error("listStoredMedia: R2 listing failed:", err);
    }
  }

  // Local disk
  try {
    const localObjects = await listLocalObjects();
    for (const o of localObjects) {
      const mimeType = mimeFromKey(o.key);
      items.push({
        provider: "local",
        objectKey: o.key,
        url: `/${o.key}`,
        filename: o.key.split("/").pop() || o.key,
        mimeType,
        type: typeFromMime(mimeType),
        size: o.size,
        lastModified: o.lastModified ? o.lastModified.toISOString() : null,
      });
    }
  } catch (err) {
    console.error("listStoredMedia: local listing failed:", err);
  }

  return { items, truncated };
}

/** Delete a stored object from whichever provider it lives on. */
export async function removeUpload(
  provider: StorageProvider,
  objectKey: string
): Promise<boolean> {
  if (!objectKey) return false;

  if (provider === "cloudflare_r2") {
    const config = await getStorageConfig();
    return deleteFromR2(objectKey, r2Override(config.r2));
  }

  return deleteLocalFile(objectKey);
}
