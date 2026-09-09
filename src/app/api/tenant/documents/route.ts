/**
 * PropertyPro - Tenant Documents API
 * API endpoints for tenant document management
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import mongoose, { Types } from "mongoose";
import { Document } from "@/models";
import { toSafeDocumentView } from "@/lib/documents/document-view";
import { mysqlQuery } from "@/lib/mysql";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  handleApiError,
  withPermissionAndDB,
  parsePaginationParams,
} from "@/lib/api-utils";

// ============================================================================
// GET /api/tenant/documents - Get tenant's documents
// ============================================================================

export const GET = withPermissionAndDB("document_access")(
  async (user: AuthenticatedAccessUser, request: NextRequest, context?: { tenantIdentityIds?: Types.ObjectId[] }) => {
    try {
      const { searchParams } = new URL(request.url);

      // Parse pagination parameters
      const { page = 1, limit = 12 } = parsePaginationParams(searchParams);

      if (mongoose.connection.readyState !== 1) {
        const leaseRows = await mysqlQuery<any[]>(
          `SELECT l.id, l.status, p.name as propertyName
           FROM leases l
           LEFT JOIN properties p ON l.propertyId = p.id
           LEFT JOIN tenants t ON l.tenantId = t.id
           WHERE (l.tenantId = ? OR t.userId = ?) AND (l.deletedAt IS NULL)`,
          [user.id, user.id]
        );

        const rows = await mysqlQuery<any[]>(
          `SELECT d.*, p.name as propertyName FROM documents d
           LEFT JOIN properties p ON d.propertyId = p.id
           WHERE (d.uploadedBy = ? OR d.leaseId IN (
             SELECT l.id FROM leases l
             LEFT JOIN tenants t ON l.tenantId = t.id
             WHERE (l.tenantId = ? OR t.userId = ?)
           )) AND (d.deletedAt IS NULL)
           ORDER BY d.createdAt DESC LIMIT ? OFFSET ?`,
          [user.id, user.id, user.id, limit, (page - 1) * limit]
        );

        const docLeaseIds = new Set((rows || []).map((r: any) => r.leaseId));

        // Generate lease agreement documents for any lease not yet in documents
        const autoLeaseDocs = (leaseRows || [])
          .filter((l: any) => !docLeaseIds.has(l.id))
          .map((l: any) => ({
            id: `doc_lease_${l.id}`,
            _id: `doc_lease_${l.id}`,
            name: `Contrat_de_bail_${(l.propertyName || "Bendo").replace(/\s+/g, "_")}.pdf`,
            title: `Contrat de bail - ${l.propertyName || "Bendo.ca"}`,
            url: `/api/leases/${l.id}/agreement`,
            fileUrl: `/api/leases/${l.id}/agreement`,
            fileType: "application/pdf",
            fileSize: 102400,
            category: "lease",
            status: (l.status || "").toLowerCase() === "active" ? "verified" : "pending",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }));

        const existingDocs = (rows || []).map((d: any) => ({
          id: d.id,
          _id: d.id,
          name: d.name,
          title: d.name,
          url: d.fileUrl,
          fileUrl: d.fileUrl,
          fileType: d.fileType,
          fileSize: d.fileSize,
          category: d.leaseId ? "lease" : "other",
          status: "verified",
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        }));

        const allDocs = [...autoLeaseDocs, ...existingDocs];
        const total = allDocs.length;

        return createSuccessResponse({
          documents: allDocs,
          pagination: {
            page,
            limit,
            total,
            pages: Math.ceil(total / limit) || 1,
          },
        });
      }

      // Get filters
      const type = searchParams.get("type");
      const status = searchParams.get("status");
      const category = searchParams.get("category");
      const search = searchParams.get("search");

      const tenantIds = context?.tenantIdentityIds?.length
        ? context.tenantIdentityIds
        : (Types.ObjectId.isValid(user.id) ? [new Types.ObjectId(user.id)] : []);

      // Build query
      let query: any = {
        $or: [
          { uploadedBy: user.id },
          { tenantId: { $in: tenantIds } },
          { sharedWith: user.id },
        ],
      };

      if (type && type !== "all") {
        query.type = type;
      }

      if (status && status !== "all") {
        query.status = status;
      }

      if (category && category !== "all") {
        query.category = category;
      }

      if (search) {
        query.$and = query.$and || [];
        query.$and.push({
          $or: [
            { name: { $regex: search, $options: "i" } },
            { description: { $regex: search, $options: "i" } },
            { tags: { $in: [new RegExp(search, "i")] } },
          ],
        });
      }

      // Get documents with pagination
      const documents = await Document.find(query)
        .populate("uploadedBy", "firstName lastName")
        .sort({ uploadedAt: -1, createdAt: -1 })
        .limit(limit)
        .skip((page - 1) * limit);

      const totalDocuments = await Document.countDocuments(query);
      const totalPages = Math.ceil(totalDocuments / limit);
      const safeDocuments = documents.map(toSafeDocumentView);

      return createSuccessResponse({
        documents: safeDocuments,
        pagination: {
          page,
          limit,
          total: totalDocuments,
          pages: totalPages,
        },
      });
    } catch (error) {
      return handleApiError(error, "Failed to fetch documents");
    }
  }
);
