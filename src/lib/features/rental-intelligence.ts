import SystemSettingsNew from "@/models/SystemSettingsNew";

/** Fail closed: no database row, connection issue, or unset flag means off. */
export async function isRentalIntelligenceEnabled(): Promise<boolean> {
  try {
    const settings = await SystemSettingsNew.getSettings();
    return settings?.featureFlags?.rentalIntelligence === true;
  } catch {
    return false;
  }
}
