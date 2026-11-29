import { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, handleApiError, withPermissionAndDB } from "@/lib/api-utils";
import SystemSettingsNew from "@/models/SystemSettingsNew";

const permission = ["system_settings", "user_management"];

export const GET = withPermissionAndDB(permission)(async () => {
  const settings = await SystemSettingsNew.getSettings();
  return createSuccessResponse({ rentalIntelligence: settings?.featureFlags?.rentalIntelligence === true });
});

export const PUT = withPermissionAndDB(permission)(async (_user: any, request: NextRequest) => {
  try {
    const body = await request.json();
    if (typeof body?.rentalIntelligence !== "boolean") return createErrorResponse("rentalIntelligence must be a boolean", 400);
    const settings = (await SystemSettingsNew.getSettings()) ?? await SystemSettingsNew.createDefaultSettings();
    settings.featureFlags = { ...settings.featureFlags, rentalIntelligence: body.rentalIntelligence };
    settings.markModified("featureFlags");
    await settings.save();
    return createSuccessResponse({ rentalIntelligence: settings.featureFlags.rentalIntelligence }, "Feature setting saved");
  } catch (error) { return handleApiError(error); }
});
