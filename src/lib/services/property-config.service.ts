/**
 * PropertyPro - Property Configuration resolver (server-side)
 *
 * DB-first resolution of the admin-configurable property/unit vocabulary
 * stored on the SystemSettingsNew singleton, following the same short-TTL
 * cache + explicit clear pattern as storage/email/payment config services.
 * Always returns a usable configuration — a missing section or DB failure
 * falls back to the built-in defaults.
 */

import connectDB from "@/lib/mongodb";
import {
  PropertyConfiguration,
  resolvePropertyConfiguration,
} from "@/lib/properties/property-config";

const CACHE_TTL_MS = 60 * 1000;
let cache: { value: PropertyConfiguration; expiresAt: number } | null = null;

/**
 * Resolve the active property configuration (DB-first, built-in fallback).
 * Results are cached for a short period; pass `force` to bypass the cache.
 */
export async function getPropertyConfig(
  force = false
): Promise<PropertyConfiguration> {
  if (!force && cache && cache.expiresAt > Date.now()) {
    return cache.value;
  }

  let resolved = resolvePropertyConfiguration(undefined);

  try {
    await connectDB();
    const mongoose = (await import("mongoose")).default;
    if (mongoose.connection.readyState === 1) {
      const { default: SystemSettingsNew } = await import(
        "@/models/SystemSettingsNew"
      );
      const settings = await SystemSettingsNew.getSettings();
      resolved = resolvePropertyConfiguration(settings?.propertyConfiguration);
    } else {
      try {
        const { mysqlQuery } = await import("@/lib/auth-sql");
        const rows = await mysqlQuery<any>(
          "SELECT valueJson FROM system_settings WHERE `key` = 'propertyConfiguration' LIMIT 1"
        );
        if (rows.length && rows[0].valueJson) {
          resolved = resolvePropertyConfiguration(JSON.parse(rows[0].valueJson));
        }
      } catch (sqlErr) {}
    }
  } catch (error) {
    // DB unreachable — serve the built-in vocabulary rather than failing.
    console.error("getPropertyConfig: falling back to defaults:", error);
  }

  cache = { value: resolved, expiresAt: Date.now() + CACHE_TTL_MS };
  return resolved;
}

/** Invalidate the cached config (call after the settings are updated). */
export function clearPropertyConfigCache(): void {
  cache = null;
}
