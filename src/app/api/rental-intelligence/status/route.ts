import { createSuccessResponse, withDatabase } from "@/lib/api-utils";
import { isRentalIntelligenceEnabled } from "@/lib/features/rental-intelligence";
export const GET = withDatabase(async () => createSuccessResponse({ enabled: await isRentalIntelligenceEnabled() }));
