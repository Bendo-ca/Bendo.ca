import { createSuccessResponse, withPermissionAndDB } from "@/lib/api-utils";
import CareerJob from "@/models/CareerJob";
export const DELETE = withPermissionAndDB("public_site_management")(async (_user: any, _request: Request, { params }: { params: Promise<{ id: string }> }) => { await CareerJob.findByIdAndDelete((await params).id); return createSuccessResponse(null, "Job deleted"); });
