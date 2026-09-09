/**
 * PropertyPro - Lease Documents API
 * API endpoint for managing lease documents
 */

export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { Document, Lease } from "@/models";
import { UserRole } from "@/types";
import { mysqlQuery, mysqlExecute } from "@/lib/mysql";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  withAccessAndDB,
  withPermissionAndDB,
  isValidObjectId,
} from "@/lib/api-utils";
import {
  LEASE_DOCUMENT_READ_ACCESS,
  canManageLeaseDocuments,
  isLeaseTenantUser,
} from "@/lib/lease-access";
import { extractObjectKey, isR2Url } from "@/lib/r2";
import { escapeRegex } from "@/lib/tenant-query";
import { toSafeDocumentView } from "@/lib/documents/document-view";

// ============================================================================
// GET /api/leases/[id]/documents - Get all documents for a lease
// ============================================================================

export const GET = withAccessAndDB(LEASE_DOCUMENT_READ_ACCESS)(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (mongoose.connection.readyState !== 1 || !isValidObjectId(id)) {
        const parsedLimit = 20;
        const page = 1;
        const rows = await mysqlQuery<any[]>(
          "SELECT * FROM documents WHERE leaseId = ? ORDER BY createdAt DESC LIMIT ?",
          [id, parsedLimit]
        );
        const countRows = await mysqlQuery<any[]>(
          "SELECT COUNT(*) as count FROM documents WHERE leaseId = ?",
          [id]
        );

        const officialAgreementDoc = {
          id: `lease_agreement_${id}`,
          _id: `lease_agreement_${id}`,
          name: `Contrat_de_bail_officiel_${id.substring(0, 8)}.pdf`,
          title: "Contrat de bail résidentiel officiel Bendo.ca",
          url: `/api/leases/${id}/agreement`,
          fileUrl: `/api/leases/${id}/agreement`,
          fileType: "application/pdf",
          fileSize: 102400,
          category: "lease",
          status: "verified",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        const existingDocs = (rows || []).map((d: any) => ({
          id: d.id,
          _id: d.id,
          name: d.name,
          title: d.name,
          url: d.fileUrl,
          fileUrl: d.fileUrl,
          fileType: d.fileType,
          fileSize: d.fileSize,
          category: "lease",
          status: "verified",
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        }));

        // Put official agreement document first
        const allDocs = [officialAgreementDoc, ...existingDocs];
        const total = (countRows[0]?.count || 0) + 1;
        const totalPages = Math.ceil(total / parsedLimit) || 1;

        return createSuccessResponse({
          documents: allDocs,
          pagination: {
            page,
            limit: parsedLimit,
            total,
            totalPages,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1,
          },
          lease: {
            id,
            documentsCount: total,
          },
        });
      }

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid lease ID", 400);
      }

      // Find the lease
      const lease = await Lease.findOne({ _id: id, deletedAt: null });
      if (!lease) {
        return createErrorResponse("Lease not found", 404);
      }

      // Check permissions - tenants can only access their own lease documents
      if (user.isTenant && !isLeaseTenantUser(user, lease)) {
        return createErrorResponse("Access denied", 403);
      }

      // Get query parameters. Coerced defensively: `?page=abc` used to reach
      // Mongo as skip(NaN), and `limit` was uncapped, so a single request could
      // ask for the entire document collection.
      const url = new URL(request.url);
      const parsedPage = Number.parseInt(
        url.searchParams.get("page") || "1",
        10
      );
      const parsedLimit = Number.parseInt(
        url.searchParams.get("limit") || "20",
        10
      );
      const page = Number.isFinite(parsedPage) ? Math.max(1, parsedPage) : 1;
      const limit = Number.isFinite(parsedLimit)
        ? Math.min(100, Math.max(1, parsedLimit))
        : 20;
      const type = url.searchParams.get("type");
      const category = url.searchParams.get("category");
      const search = url.searchParams.get("search");

      // Build query
      const query: any = {
        leaseId: lease._id,
        deletedAt: null,
      };

      if (type) {
        query.type = type;
      }

      if (category) {
        query.category = category;
      }

      if (search) {
        // Escaped so the search box stays a literal substring match. Unescaped,
        // a caller could inject regex syntax and make the database do
        // catastrophic backtracking on every document.
        const safe = escapeRegex(search);
        query.$or = [
          { name: { $regex: safe, $options: "i" } },
          { description: { $regex: safe, $options: "i" } },
          { tags: { $in: [new RegExp(safe, "i")] } },
        ];
      }

      // Get total count
      const total = await Document.countDocuments(query);

      // Get documents with pagination
      const documents = await Document.find(query)
        .populate("uploadedBy", "firstName lastName")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit);

      // Calculate pagination info
      const totalPages = Math.ceil(total / limit);
      const hasNextPage = page < totalPages;
      const hasPrevPage = page > 1;

      return createSuccessResponse({
        documents: documents.map(toSafeDocumentView),
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNextPage,
          hasPrevPage,
        },
        lease: {
          id: lease._id,
          documentsCount: total,
        },
      });
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// POST /api/leases/[id]/documents - Add document URL to lease
// ============================================================================

export const POST = withPermissionAndDB([
  "document_management",
  "lease_edit",
  "lease_management",
])(
  async (
    user: AuthenticatedAccessUser,
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    try {
      const { id } = await params;

      if (!isValidObjectId(id)) {
        return createErrorResponse("Invalid lease ID", 400);
      }

      const body = await request.json();
      const {
        documentUrl,
        name,
        description,
        type = "lease",
        category = "lease",
      } = body;

      if (!documentUrl) {
        return createErrorResponse("Document URL is required", 400);
      }

      if (mongoose.connection.readyState !== 1) {
        const docId = "doc_" + Date.now();
        await mysqlExecute(
          "INSERT INTO documents (id, name, fileUrl, fileType, fileSize, uploadedBy, propertyId, leaseId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, NOW(), NOW())",
          [docId, name || "Document", documentUrl, type, 0, user.id, id]
        );
        return createSuccessResponse(
          {
            document: {
              id: docId,
              _id: docId,
              name: name || "Document",
              url: documentUrl,
              fileUrl: documentUrl,
              fileType: type,
              createdAt: new Date(),
            },
            lease: { id },
          },
          "Document added to lease successfully",
          201
        );
      }
      if (!isR2Url(documentUrl)) {
        return createErrorResponse(
          "Lease documents must come from the configured private document store",
          400
        );
      }

      // Find the lease
      const lease = await Lease.findOne({ _id: id, deletedAt: null });
      if (!lease) {
        return createErrorResponse("Lease not found", 404);
      }

      if (!canManageLeaseDocuments(user)) {
        return createErrorResponse("Insufficient permissions", 403);
      }

      if ((lease.documents?.length ?? 0) >= 10) {
        return createErrorResponse(
          "This lease already has the maximum of 10 documents",
          409
        );
      }

      // Check if document URL already exists
      if (lease.documents.includes(documentUrl)) {
        return createErrorResponse("Document URL already exists", 400);
      }

      const document = new Document({
          name: name || "Lease Document",
          description: description || "Document for lease",
          type,
          category,
          fileUrl: "/pending-private-document",
          fileSize: 0, // Unknown for external URLs
          mimeType: "application/octet-stream", // Unknown for external URLs
          uploadedBy: user.id,
          leaseId: lease._id,
          propertyId: lease.propertyId,
          tenantId: lease.tenantId,
          status: "active",
          isRequired: false,
          r2ObjectKey: extractObjectKey(documentUrl) || undefined,
      });
      document.fileUrl = `/api/tenant/documents/${document._id}/download`;
      await document.save();
      await document.populate("uploadedBy", "firstName lastName");

      const linked = await Lease.updateOne(
        {
          _id: lease._id,
          documents: { $ne: document.fileUrl },
          $expr: {
            $lt: [{ $size: { $ifNull: ["$documents", []] } }, 10],
          },
        },
        { $push: { documents: document.fileUrl } }
      );
      if (linked.modifiedCount !== 1) {
        await Document.deleteOne({ _id: document._id });
        return createErrorResponse(
          "The document could not be attached because the lease changed; refresh and try again",
          409
        );
      }
      lease.documents.push(document.fileUrl);

      return createSuccessResponse({
        message: "Document added successfully",
        documentUrl: document.fileUrl,
        document: toSafeDocumentView(document),
        lease: {
          id: lease._id,
          documents: lease.documents,
        },
      });
    } catch (error) {
      return handleApiError(error);
    }
  }
);
