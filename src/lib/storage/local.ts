/**
 * PropertyPro - Local Disk Storage Provider
 *
 * Writes uploaded files to `public/uploads/media/YYYY/MM/` so they are served
 * as static assets at `/uploads/media/...`. Used when the active storage
 * provider is "local" (the default for self-hosted installs without R2).
 *
 * Server-side only — imports Node's fs. Import from API routes only.
 */

import { writeFile, mkdir, unlink, readdir, stat } from "fs/promises";
import { existsSync } from "fs";
import path from "path";

const PUBLIC_DIR = path.join(process.cwd(), "public");
/** Root for media uploads, relative to `public/`. */
const MEDIA_ROOT = "uploads/media";

function sanitize(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9.-]/g, "_")
    .replace(/_{2,}/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
}

import sharp from "sharp";

export interface LocalSaveResult {
  /** Path relative to `public/`, e.g. `uploads/media/2026/07/173..-ab12-photo.png`. */
  objectKey: string;
  /** Public URL path, e.g. `/uploads/media/2026/07/173..-ab12-photo.png`. */
  url: string;
  size: number;
  width?: number;
  height?: number;
}

/** Persist a file to the local public/uploads directory. */
export async function saveLocalFile(
  file: File,
  customFolder?: string
): Promise<LocalSaveResult> {
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");

  let baseDir = MEDIA_ROOT;
  if (customFolder) {
    // Sanitize custom folder e.g. "PropertyPro/properties" -> "uploads/properties"
    const cleaned = customFolder
      .replace(/^PropertyPro\/?/i, "")
      .replace(/[^a-zA-Z0-9_\-\/]/g, "")
      .replace(/\/+/g, "/")
      .replace(/^\/+|\/+$/g, "");
    if (cleaned) {
      baseDir = path.posix.join("uploads", cleaned);
    }
  }

  const dirRel = path.posix.join(baseDir, `${year}`, month);
  const dirAbs = path.join(PUBLIC_DIR, dirRel);
  if (!existsSync(dirAbs)) {
    await mkdir(dirAbs, { recursive: true });
  }

  const ext = (file.name.split(".").pop() || "bin").toLowerCase();
  const base = sanitize(file.name.replace(/\.[^.]+$/, "")) || "file";
  const rand = Math.random().toString(36).slice(2, 8);
  const filename = `${Date.now()}-${rand}-${base}.${ext}`;

  const objectKey = path.posix.join(dirRel, filename);
  const fileAbs = path.join(PUBLIC_DIR, objectKey);
  await writeFile(fileAbs, buffer);

  let width: number | undefined;
  let height: number | undefined;
  if (file.type.startsWith("image/")) {
    try {
      const meta = await sharp(buffer).metadata();
      width = meta.width;
      height = meta.height;
    } catch {
      // Ignore sharp metadata extraction errors
    }
  }

  return {
    objectKey,
    url: `/${objectKey}`,
    size: buffer.length,
    width,
    height,
  };
}

export interface LocalListedObject {
  key: string;
  size: number;
  lastModified?: Date;
}

/** Recursively list every file under `public/uploads/` (relative keys). */
export async function listLocalObjects(): Promise<LocalListedObject[]> {
  const root = path.join(PUBLIC_DIR, "uploads");
  if (!existsSync(root)) return [];

  const out: LocalListedObject[] = [];
  async function walk(absDir: string) {
    const entries = await readdir(absDir, { withFileTypes: true });
    for (const entry of entries) {
      const abs = path.join(absDir, entry.name);
      if (entry.isDirectory()) {
        await walk(abs);
      } else if (entry.isFile()) {
        const st = await stat(abs);
        const key = path.relative(PUBLIC_DIR, abs).split(path.sep).join("/");
        out.push({ key, size: st.size, lastModified: st.mtime });
      }
    }
  }
  await walk(root);
  return out;
}

/** Delete a locally-stored file. Only allows removing files under `uploads/`. */
export async function deleteLocalFile(objectKey: string): Promise<boolean> {
  try {
    const normalized = objectKey.replace(/^\/+/, "");
    // Guard against path traversal — only files inside uploads/ may be removed.
    if (!normalized.startsWith("uploads/") || normalized.includes("..")) {
      return false;
    }
    const fileAbs = path.join(PUBLIC_DIR, normalized);
    if (existsSync(fileAbs)) {
      await unlink(fileAbs);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
