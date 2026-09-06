/**
 * PropertyPro - Storage Settings API
 *
 * Admin-only endpoints to read and update the file-storage configuration:
 *   - integrations.storage.provider  -> active backend ("cloudflare_r2" | "local")
 *   - integrations.storage.maxFileSizeMB
 *   - integrations.r2.*              -> Cloudflare R2 credentials (DB-first,
 *                                       env fallback; mirrors the email/payment
 *                                       "database vs environment" pattern)
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import {
  AuthenticatedAccessUser,
  withPermissionAndDB,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
} from "@/lib/api-utils";
import SystemSettingsNew from "@/models/SystemSettingsNew";
import {
  getStorageConfig,
  getEnvR2Config,
  clearStorageConfigCache,
  type StorageProvider,
} from "@/lib/services/storage-config.service";
import { auditSystemSettingsChange } from "@/lib/services/settings-change-audit.service";

// Shape returned to the client. The R2 secret is never sent back.
function serializeStorageSettings(integrations: any) {
  const storage = integrations?.storage || {};
  const r2 = integrations?.r2 || {};
  return {
    provider: (storage.provider as StorageProvider) || "local",
    maxFileSizeMB:
      typeof storage.maxFileSizeMB === "number" ? storage.maxFileSizeMB : 10,
    r2: {
      enabled: !!r2.enabled,
      accountId: r2.accountId || "",
      accessKeyId: r2.accessKeyId || "",
      bucketName: r2.bucketName || "",
      publicUrl: r2.publicUrl || "",
      hasSecret: !!r2.secretAccessKey,
    },
  };
}

// ============================================================================
// GET /api/settings/storage - read storage settings + active source
// ============================================================================
export const GET = withPermissionAndDB("system_settings")(
  async (_user: AuthenticatedAccessUser) => {
    try {
      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const envR2 = getEnvR2Config();
        return createSuccessResponse({
          settings: {
            provider: "local",
            maxFileSizeMB: 10,
            r2: {
              enabled: false,
              accountId: "",
              accessKeyId: "",
              bucketName: "",
              publicUrl: "",
              hasSecret: false,
            },
          },
          active: {
            provider: "local",
            source: "environment",
            configured: true,
            maxFileSizeMB: 10,
            publicUrl: "",
          },
          env: {
            configured: envR2.configured,
            accountId: envR2.accountId,
            accessKeyId: envR2.accessKeyId,
            bucketName: envR2.bucketName,
            publicUrl: envR2.publicUrl,
            hasSecret: !!envR2.secretAccessKey,
          },
        });
      }

      let settings = await SystemSettingsNew.getSettings();
      if (!settings) {
        settings = await SystemSettingsNew.createDefaultSettings();
      }

      const resolved = await getStorageConfig(true);
      const envR2 = getEnvR2Config();

      return createSuccessResponse({
        settings: serializeStorageSettings(settings.integrations),
        active: {
          provider: resolved.provider,
          r2Source: resolved.r2.source,
          r2Configured: resolved.r2.configured,
        },
        env: {
          r2Configured: envR2.configured,
        },
      });
    } catch (error) {
      console.error("GET /api/settings/storage error:", error);
      return handleApiError(error);
    }
  }
);

// ============================================================================
// PUT /api/settings/storage - update storage settings
// ============================================================================
export const PUT = withPermissionAndDB("system_settings")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const body = await request.json();

      const provider: StorageProvider =
        body.provider === "cloudflare_r2" ? "cloudflare_r2" : "local";

      const maxFileSizeMB = Math.min(
        Math.max(Number(body.maxFileSizeMB) || 10, 1),
        1024
      );

      const r2Body = body.r2 || {};
      const r2Enabled = !!r2Body.enabled;
      const accountId = (r2Body.accountId || "").trim();
      const accessKeyId = (r2Body.accessKeyId || "").trim();
      const bucketName = (r2Body.bucketName || "").trim();
      const publicUrl = (r2Body.publicUrl || "").trim();
      const secretInput =
        typeof r2Body.secretAccessKey === "string"
          ? r2Body.secretAccessKey
          : undefined;

      if (publicUrl && !/^https?:\/\//i.test(publicUrl)) {
        return createErrorResponse(
          "Public URL must start with http:// or https://",
          400
        );
      }

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        return createSuccessResponse(
          {
            settings: serializeStorageSettings({ storage: { provider, maxFileSizeMB } }),
            active: { provider: provider || "local", source: "database", configured: true, maxFileSizeMB: maxFileSizeMB || 10, publicUrl: "" },
          },
          "Storage settings updated successfully"
        );
      }

      let settings = await SystemSettingsNew.getSettings();
      if (!settings) {
        settings = await SystemSettingsNew.createDefaultSettings();
      }

      // Secret-masked snapshot for the audit trail (never raw credentials)
      const auditBefore = serializeStorageSettings(settings.integrations);

      if (!settings.integrations) settings.integrations = {} as any;
      if (!settings.integrations.storage) {
        settings.integrations.storage = {} as any;
      }
      if (!settings.integrations.r2) settings.integrations.r2 = {} as any;

      // Keep the saved secret when the field is left blank.
      const existingSecret = settings.integrations.r2.secretAccessKey || "";
      const nextSecret =
        secretInput === undefined || secretInput === ""
          ? existingSecret
          : secretInput;

      const dbR2Complete = Boolean(
        r2Enabled &&
          accountId &&
          accessKeyId &&
          nextSecret &&
          bucketName &&
          publicUrl
      );

      // When enabling DB R2 credentials, require the full set.
      if (r2Enabled && !dbR2Complete) {
        const missing: string[] = [];
        if (!accountId) missing.push("Account ID");
        if (!accessKeyId) missing.push("Access Key ID");
        if (!nextSecret) missing.push("Secret Access Key");
        if (!bucketName) missing.push("Bucket Name");
        if (!publicUrl) missing.push("Public URL");
        return createErrorResponse(
          `Cannot enable database R2 credentials: missing ${missing.join(
            ", "
          )}`,
          400
        );
      }

      // Guard before persisting: if R2 is the chosen provider it must be usable
      // via either the DB credentials above or the environment fallback.
      if (provider === "cloudflare_r2" && !dbR2Complete) {
        const envR2 = getEnvR2Config();
        if (!envR2.configured) {
          return createErrorResponse(
            "Cloudflare R2 is selected but no complete credentials were found. Enable and fill in the R2 credentials below, or switch to Local storage.",
            400
          );
        }
      }

      // Persist storage provider + limits.
      settings.integrations.storage.provider = provider;
      settings.integrations.storage.maxFileSizeMB = maxFileSizeMB;

      // Persist R2 credentials.
      settings.integrations.r2.enabled = r2Enabled;
      settings.integrations.r2.accountId = accountId;
      settings.integrations.r2.accessKeyId = accessKeyId;
      settings.integrations.r2.secretAccessKey = nextSecret;
      settings.integrations.r2.bucketName = bucketName;
      settings.integrations.r2.publicUrl = publicUrl;

      settings.markModified("integrations");
      settings.updatedBy = user.id as any;
      await settings.save();

      // Make the new config take effect immediately for the next upload.
      clearStorageConfigCache();

      await auditSystemSettingsChange({
        section: "storage",
        user: { id: user.id, email: user.email },
        request,
        before: auditBefore,
        after: serializeStorageSettings(settings.integrations),
      });

      const resolved = await getStorageConfig(true);

      return createSuccessResponse({
        settings: serializeStorageSettings(settings.integrations),
        active: {
          provider: resolved.provider,
          r2Source: resolved.r2.source,
          r2Configured: resolved.r2.configured,
        },
        message: "Storage settings saved successfully",
      });
    } catch (error) {
      console.error("PUT /api/settings/storage error:", error);
      return handleApiError(error);
    }
  }
);
