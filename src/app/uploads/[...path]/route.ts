/**
 * Sert les fichiers téléversés après le démarrage du serveur : `next start` ne sert
 * que les fichiers présents dans `public/` au moment du démarrage.
 * Les documents privés ne passent jamais par ici (voir lib/storage/local-objects).
 */

import { readFile } from "fs/promises";
import path from "path";

export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
};

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  const root = path.join(process.cwd(), "public", "uploads");
  const file = path.resolve(root, ...segments);
  if (!file.startsWith(root + path.sep)) return new Response("Not found", { status: 404 });

  try {
    const body = await readFile(file);
    const type = CONTENT_TYPES[path.extname(file).toLowerCase()];
    return new Response(new Uint8Array(body), {
      headers: {
        "Content-Type": type ?? "application/octet-stream",
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        ...(type ? {} : { "Content-Disposition": "attachment" }),
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
