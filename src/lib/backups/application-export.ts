import { lstat, opendir, readlink } from "node:fs/promises";
import path from "node:path";
import { finished } from "node:stream/promises";
import type { Readable } from "node:stream";
import type { Archiver } from "archiver";
import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";

import {
  shouldIncludeApplicationPath,
  toSafeArchivePath,
} from "./backup-policy";
import { getStorageConfig } from "@/lib/services/storage-config.service";

export interface ApplicationFileSummary {
  fileCount: number;
  symlinkCount: number;
  uncompressedBytes: number;
}

export interface ObjectStorageSummary {
  provider: "local" | "cloudflare_r2";
  included: boolean;
  objectCount: number;
  uncompressedBytes: number;
  error?: string;
}

export async function appendApplicationFiles(
  archive: Archiver,
  applicationRoot = process.cwd(),
  archiveRoot = "application",
): Promise<ApplicationFileSummary> {
  const summary: ApplicationFileSummary = {
    fileCount: 0,
    symlinkCount: 0,
    uncompressedBytes: 0,
  };

  async function walk(relativeDirectory: string): Promise<void> {
    const absoluteDirectory = path.join(applicationRoot, relativeDirectory);
    const directory = await opendir(absoluteDirectory);

    for await (const entry of directory) {
      const relativePath = path.join(relativeDirectory, entry.name);
      const posixRelativePath = relativePath.split(path.sep).join("/");
      if (!shouldIncludeApplicationPath(posixRelativePath, entry.isDirectory())) {
        continue;
      }

      if (entry.isDirectory()) {
        await walk(relativePath);
        continue;
      }

      const absolutePath = path.join(applicationRoot, relativePath);
      const stats = await lstat(absolutePath);
      const entryName = `${toSafeArchivePath(archiveRoot)}/${toSafeArchivePath(
        posixRelativePath,
      )}`;

      if (stats.isSymbolicLink()) {
        // Preserve the link itself. Never follow a deployment symlink outside
        // the application root, which could accidentally package host secrets.
        archive.symlink(entryName, await readlink(absolutePath), stats.mode);
        summary.symlinkCount += 1;
      } else if (stats.isFile()) {
        archive.file(absolutePath, {
          name: entryName,
          date: stats.mtime,
          mode: stats.mode,
        });
        summary.fileCount += 1;
        summary.uncompressedBytes += stats.size;
      }
    }
  }

  await walk("");
  return summary;
}


function createR2Client(config: {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
}): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

/** Include active R2 media because those objects do not exist under public/. */
export async function appendObjectStorage(
  archive: Archiver,
): Promise<ObjectStorageSummary> {
  const storage = await getStorageConfig(true);
  if (storage.provider !== "cloudflare_r2") {
    return {
      provider: "local",
      included: true,
      objectCount: 0,
      uncompressedBytes: 0,
    };
  }

  if (!storage.r2.configured) {
    return {
      provider: "cloudflare_r2",
      included: false,
      objectCount: 0,
      uncompressedBytes: 0,
      error: "R2 is active but its credentials are incomplete.",
    };
  }

  const client = createR2Client(storage.r2);
  const objects: Array<{
    key: string;
    archivePath: string;
    size: number;
    etag?: string;
    lastModified?: string;
    contentType?: string;
  }> = [];
  let continuationToken: string | undefined;

  try {
    do {
      const page = await client.send(
        new ListObjectsV2Command({
          Bucket: storage.r2.bucketName,
          ContinuationToken: continuationToken,
        }),
      );

      for (const item of page.Contents || []) {
        if (!item.Key) continue;
        const result = await client.send(
          new GetObjectCommand({
            Bucket: storage.r2.bucketName,
            Key: item.Key,
          }),
        );
        if (!result.Body) {
          throw new Error(`R2 returned an empty body for ${item.Key}`);
        }

        const archivePath = `storage/r2/${toSafeArchivePath(item.Key)}`;
        const body = result.Body as unknown as Readable;
        archive.append(body, {
          name: archivePath,
          date: item.LastModified,
        });
        await finished(body);

        objects.push({
          key: item.Key,
          archivePath,
          size: item.Size || 0,
          etag: item.ETag,
          lastModified: item.LastModified?.toISOString(),
          contentType: result.ContentType,
        });
      }

      continuationToken = page.IsTruncated
        ? page.NextContinuationToken
        : undefined;
    } while (continuationToken);

    archive.append(
      JSON.stringify(
        {
          provider: "cloudflare_r2",
          bucketName: storage.r2.bucketName,
          generatedAt: new Date().toISOString(),
          objects,
        },
        null,
        2,
      ),
      { name: "storage/r2-manifest.json" },
    );

    return {
      provider: "cloudflare_r2",
      included: true,
      objectCount: objects.length,
      uncompressedBytes: objects.reduce((total, item) => total + item.size, 0),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    archive.append(
      `R2 media could not be included: ${message}\n`,
      { name: "BACKUP-INCOMPLETE.txt" },
    );
    return {
      provider: "cloudflare_r2",
      included: false,
      objectCount: objects.length,
      uncompressedBytes: objects.reduce((total, item) => total + item.size, 0),
      error: message,
    };
  } finally {
    client.destroy();
  }
}
