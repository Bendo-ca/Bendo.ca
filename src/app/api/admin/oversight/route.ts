import {
  createSuccessResponse,
  handleApiError,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { getAdminOversightData } from "@/lib/services/admin-oversight.service";

export const GET = withPermissionAndDB("audit_logs")(async () => {
  try {
    const data = await getAdminOversightData();
    return createSuccessResponse(data);
  } catch (error) {
    return handleApiError(error, "Failed to load admin oversight");
  }
});
