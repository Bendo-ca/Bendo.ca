/**
 * Stockage sur disque utilisé quand Cloudflare R2 n'est pas configuré.
 *
 * - Public  : `public/uploads/…`, clé `uploads/…`, servi par `/uploads/…`.
 * - Privé   : `private-uploads/…` (ou PRIVATE_UPLOAD_DIR), clé `private:…`, jamais
 *             servi directement : uniquement par les routes authentifiées.
 *
 * Serveur seulement.
 */

import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";

const PRIVATE_PREFIX = "private:";
const PUBLIC_PREFIX = "uploads/";

const publicRoot = () => path.join(process.cwd(), "public", "uploads");
const privateRoot = () =>
  path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), "private-uploads"));

// Les routes de suppression passent parfois l'adresse publique (`/uploads/…`)
// plutôt que la clé (`uploads/…`) : les deux désignent le même fichier.
const toKey = (keyOrUrl: string) => keyOrUrl.replace(/^\/(?=uploads\/)/, "");

export function isLocalObjectKey(keyOrUrl: string): boolean {
  const key = toKey(keyOrUrl);
  return key.startsWith(PRIVATE_PREFIX) || key.startsWith(PUBLIC_PREFIX);
}

function safeSegments(value: string): string[] {
  return value
    .split("/")
    .map((segment) => segment.replace(/[^a-zA-Z0-9._-]/g, "_"))
    .filter((segment) => segment !== "" && segment !== "." && segment !== "..");
}

function resolveInside(root: string, relative: string): string {
  const absolute = path.resolve(root, relative);
  if (!absolute.startsWith(root + path.sep)) throw new Error("Invalid object key");
  return absolute;
}

function locate(keyOrUrl: string): string {
  const key = toKey(keyOrUrl);
  if (key.startsWith(PRIVATE_PREFIX)) return resolveInside(privateRoot(), key.slice(PRIVATE_PREFIX.length));
  if (key.startsWith(PUBLIC_PREFIX)) return resolveInside(publicRoot(), key.slice(PUBLIC_PREFIX.length));
  throw new Error("Not a local object key");
}

export async function saveLocalObject(
  buffer: Buffer,
  folder: string,
  filename: string,
  isPrivate = false
): Promise<{ url: string; objectKey: string }> {
  const relative = [...safeSegments(folder), ...safeSegments(filename)].join("/");
  const objectKey = (isPrivate ? PRIVATE_PREFIX : PUBLIC_PREFIX) + relative;
  const absolute = locate(objectKey);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, buffer);
  return { objectKey, url: isPrivate ? `private-storage://${relative}` : `/${objectKey}` };
}

export async function readLocalObject(key: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(locate(key)));
}

export async function deleteLocalObject(key: string): Promise<boolean> {
  try {
    await unlink(locate(key));
    return true;
  } catch {
    return false;
  }
}
