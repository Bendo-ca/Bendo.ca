import { NextRequest } from "next/server";
import CareerJob from "@/models/CareerJob";
import { createErrorResponse, createSuccessResponse, handleApiError, withDatabase, withPermissionAndDB } from "@/lib/api-utils";
export const GET = withDatabase(async () => createSuccessResponse(await CareerJob.find({ active: true }).sort({ createdAt: -1 }).lean()));
export const POST = withPermissionAndDB("public_site_management")(async (_user: any, request: NextRequest) => { try { const body = await request.json(); if (!body.title || !body.location || !body.description) return createErrorResponse("Title, location, and description are required"); return createSuccessResponse(await CareerJob.create({ title: body.title, location: body.location, department: body.department || "", description: body.description, active: body.active !== false }), "Job created", 201); } catch (error) { return handleApiError(error); } });
