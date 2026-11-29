import { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, handleApiError, withDatabase } from "@/lib/api-utils";
import { getLeasingAccess } from "@/lib/leasing/access";
import { Property } from "@/models";
export const GET = withDatabase(async (_request: NextRequest) => { try { const access = await getLeasingAccess(); if (!access) return createErrorResponse("Leasing portal access is not available", 403); const propertyIds = access.isOwnerOrManager ? [] : access.assignments.map((item: any) => item.propertyId).filter(Boolean); const query: any = access.isOwnerOrManager ? { $or: [{ ownerId: access.user.id }, { managerId: access.user.id }] } : { _id: { $in: propertyIds } }; const properties = await Property.find(query).select("name address type status units images ownerId managerId").lean(); return createSuccessResponse(properties); } catch (error) { return handleApiError(error); } });
