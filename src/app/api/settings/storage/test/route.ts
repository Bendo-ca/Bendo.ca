/**
 * PropertyPro - Storage Connection Test
 *
 * POST /api/settings/storage/test
 * Admin-only. Verifies Cloudflare R2 credentials by issuing a HeadBucket call.
 * Uses the credentials posted from the form (unsaved); when the secret field is
 * left blank, the currently-saved secret is used so admins can re-test without
 * re-typing it.
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { S3Client, HeadBucketCommand } from "@aws-sdk/client-s3";
import {
  AuthenticatedAccessUser,
  withPermissionAndDB,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
} from "@/lib/api-utils";
import mongoose from "mongoose";
import SystemSettingsNew from "@/models/SystemSettingsNew";
import { getEnvR2Config } from "@/lib/services/storage-config.service";

export const POST = withPermissionAndDB("system_settings")(
  async (_user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const body = await request.json();
      const env = getEnvR2Config();

      const accountId = (body.accountId || "").trim() || env.accountId;
      const accessKeyId = (body.accessKeyId || "").trim() || env.accessKeyId;
      const bucketName = (body.bucketName || "").trim() || env.bucketName;

      let secretAccessKey =
        typeof body.secretAccessKey === "string" && body.secretAccessKey !== ""
          ? body.secretAccessKey
          : "";

      // Fall back to the saved secret, then env, when the form field is blank.
      if (!secretAccessKey) {
        const settings = mongoose.connection.readyState
          ? await SystemSettingsNew.getSettings()
          : null;
        secretAccessKey =
          settings?.integrations?.r2?.secretAccessKey ||
          env.secretAccessKey ||
          "";
      }

      const missing: string[] = [];
      if (!accountId) missing.push("Account ID");
      if (!accessKeyId) missing.push("Access Key ID");
      if (!secretAccessKey) missing.push("Secret Access Key");
      if (!bucketName) missing.push("Bucket Name");
      if (missing.length > 0) {
        return createErrorResponse(
          `Missing R2 credentials: ${missing.join(", ")}`,
          400
        );
      }

      const client = new S3Client({
        region: "auto",
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId, secretAccessKey },
      });

      try {
        await client.send(new HeadBucketCommand({ Bucket: bucketName }));
      } catch (err: any) {
        const status = err?.$metadata?.httpStatusCode;
        // A 404 means credentials worked but the bucket name is wrong.
        if (status === 404 || err?.name === "NotFound") {
          return createErrorResponse(
            `Connected to R2, but bucket "${bucketName}" was not found. Check the bucket name.`,
            400
          );
        }
        if (status === 403 || err?.name === "Forbidden") {
          return createErrorResponse(
            "R2 rejected the credentials (403 Forbidden). Check the Access Key ID and Secret Access Key.",
            400
          );
        }
        return createErrorResponse(
          `R2 connection failed: ${err?.message || "Unknown error"}`,
          400
        );
      }

      return createSuccessResponse({
        message: `Successfully connected to bucket "${bucketName}".`,
      });
    } catch (error) {
      console.error("POST /api/settings/storage/test error:", error);
      return handleApiError(error);
    }
  }
);
