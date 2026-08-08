/**
 * PropertyPro - Storage Configuration Resolver
 *
 * Resolves the active file-storage configuration for the Media library:
 *   - provider: which backend is active ("cloudflare_r2" | "local").
 *   - r2: Cloudflare R2 credentials with a DB-first, env-fallback strategy
 *     (mirrors the email/payment resolvers). When an admin has saved & enabled
 *     R2 credentials in the database (SystemSettingsNew.integrations.r2), those
 *     are used; otherwise it falls back to the R2_* environment variables.
 *
 * The resolved config is cached briefly so uploads don't hit the DB every time.
 * Call `clearStorageConfigCache()` after settings change so the next upload
 * picks up the new values immediately.
 */

import connectDB from "@/lib/mongodb";

export type StorageProvider = "cloudflare_r2" | "local";

export interface ResolvedR2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
  /** Where the active R2 credentials came from. */
  source: "database" | "environment";
  /** True when all credentials required to talk to R2 are present. */
  configured: boolean;
}

export interface ResolvedStorageConfig {
  provider: StorageProvider;
  maxFileSizeMB: number;
  r2: ResolvedR2Config;
}

const CACHE_TTL_MS = 60 * 1000;
let cache: { value: ResolvedStorageConfig; expiresAt: number } | null = null;

/** Build the environment-variable based R2 credentials. */
export function getEnvR2Config(): ResolvedR2Config {
  const accountId = process.env.R2_ACCOUNT_ID || "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || "";
  const bucketName = process.env.R2_BUCKET_NAME || "";
  const publicUrl = process.env.R2_PUBLIC_URL || "";

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
    source: "environment",
    configured: Boolean(
      accountId && accessKeyId && secretAccessKey && bucketName && publicUrl
    ),
  };
}

/**
 * Resolve the active storage configuration (DB-first, env-fallback).
 * Results are cached for a short period; pass `force` to bypass the cache.
 */
export async function getStorageConfig(
  force = false
): Promise<ResolvedStorageConfig> {
  if (!force && cache && cache.expiresAt > Date.now()) {
    return cache.value;
  }

  const envR2 = getEnvR2Config();
  let resolved: ResolvedStorageConfig = {
    provider: "local",
    maxFileSizeMB: 10,
    r2: envR2,
  };

  try {
    await connectDB();
    const { default: SystemSettingsNew } = await import(
      "@/models/SystemSettingsNew"
    );
    const settings = await SystemSettingsNew.getSettings();
    const integrations = settings?.integrations;
    const storage = integrations?.storage;
    const r2 = integrations?.r2;

    const provider: StorageProvider =
      storage?.provider === "cloudflare_r2" ? "cloudflare_r2" : "local";
    const maxFileSizeMB =
      typeof storage?.maxFileSizeMB === "number" && storage.maxFileSizeMB > 0
        ? storage.maxFileSizeMB
        : 10;

    // Prefer DB R2 credentials when the admin has enabled them and they are
    // complete; otherwise fall back to the environment credentials.
    let resolvedR2 = envR2;
    if (
      r2?.enabled &&
      r2.accountId &&
      r2.accessKeyId &&
      r2.secretAccessKey &&
      r2.bucketName &&
      r2.publicUrl
    ) {
      resolvedR2 = {
        accountId: r2.accountId,
        accessKeyId: r2.accessKeyId,
        secretAccessKey: r2.secretAccessKey,
        bucketName: r2.bucketName,
        publicUrl: r2.publicUrl,
        source: "database",
        configured: true,
      };
    }

    resolved = { provider, maxFileSizeMB, r2: resolvedR2 };
  } catch (error) {
    // DB unreachable or model missing — fall back to env/local config silently.
    console.error("getStorageConfig: falling back to env config:", error);
  }

  cache = { value: resolved, expiresAt: Date.now() + CACHE_TTL_MS };
  return resolved;
}

/** Invalidate the cached storage config (call after settings are updated). */
export function clearStorageConfigCache(): void {
  cache = null;
}
