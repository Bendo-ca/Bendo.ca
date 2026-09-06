/**
 * PropertyPro - Tenant Tickets API Routes
 * Simplified ticket creation endpoint for tenants
 */

import { NextRequest } from "next/server";
import { Lease, Ticket } from "@/models";
import { UserRole, TicketStatus } from "@/types";
import {
  AuthenticatedAccessUser,
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  parseRequestBody,
  createPaginationInfo,
  parsePaginationParams,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { ticketSchema, validateSchema } from "@/lib/validations";
import { tenantCanReferenceAllDocuments } from "@/lib/tenant-document-access";
import { isTenantDocumentLink } from "@/lib/tenant-document-links";
import { isR2Url } from "@/lib/r2";

// Tenant ticket attachments come from the shared ticket form, which uploads
// images via /api/upload/images and stores their URLs (same as the landlord
// flow). Allowed values are exactly: an owned tenant-document download link
// (ownership verified by the caller), a platform R2 image URL, or a same-origin
// app-relative path. Anything else — a foreign host, a protocol-relative
// "//host" URL, or a javascript:/data: URL — is rejected so a tenant cannot
// store arbitrary external content that is later rendered in the staff view.
function classifyTicketAttachments(urls: unknown[]): {
  documentLinks: string[];
  valid: boolean;
} {
  const documentLinks: string[] = [];
  for (const url of urls) {
    if (typeof url !== "string" || !url) {
      return { documentLinks, valid: false };
    }
    if (isTenantDocumentLink(url)) {
      documentLinks.push(url);
      continue;
    }
    // Same-origin app-relative path ("/media/…") — but not protocol-relative
    // "//evil.com", which the browser resolves to a foreign host.
    const isAppRelative = url.startsWith("/") && !url.startsWith("//");
    if (isAppRelative || isR2Url(url)) {
      continue;
    }
    return { documentLinks, valid: false };
  }
  return { documentLinks, valid: true };
}

// ============================================================================
// GET /api/tenant/tickets - Get tenant's own tickets
// ============================================================================

export const GET = withPermissionAndDB("maintenance_requests")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const { searchParams } = new URL(request.url);
      const paginationParams = parsePaginationParams(searchParams);

      const query: Record<string, unknown> = {
        tenantId: user.id,
      };

      const status = searchParams.get("status");
      const category = searchParams.get("category");

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/mysql");
        let sql = "SELECT * FROM tickets WHERE tenantId = ?";
        const sqlParams: any[] = [user.id];
        if (status) {
          sql += " AND status = ?";
          sqlParams.push(status);
        }
        if (category) {
          sql += " AND category = ?";
          sqlParams.push(category);
        }
        sql += " ORDER BY createdAt DESC";

        const rows = await mysqlQuery<any[]>(sql, sqlParams);
        const tickets = (rows || []).map((t) => ({ ...t, _id: t.id }));
        const total = tickets.length;
        const { page = 1, limit = 12 } = paginationParams;
        const offset = Math.max((page - 1) * limit, 0);
        const paged = tickets.slice(offset, offset + limit);

        return createSuccessResponse(
          paged,
          "Tickets fetched successfully",
          createPaginationInfo(page, limit, total)
        );
      }
      if (category) {
        query.category = category;
      }

      if (paginationParams.search) {
        query.$or = [
          { title: { $regex: paginationParams.search, $options: "i" } },
          { description: { $regex: paginationParams.search, $options: "i" } },
          { ticketNumber: { $regex: paginationParams.search, $options: "i" } },
        ];
      }

      const { page = 1, limit = 12 } = paginationParams;
      const skip = (page - 1) * limit;

      const [tickets, total] = await Promise.all([
        Ticket.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .populate("propertyId", "name address")
          .populate("assignedTo", "firstName lastName avatar")
          .lean(),
        Ticket.countDocuments(query),
      ]);

      const pagination = createPaginationInfo(page, limit, total);

      return createSuccessResponse(
        tickets,
        "Tickets fetched successfully",
        pagination
      );
    } catch (error) {
      return handleApiError(error);
    }
  }
);

// ============================================================================
// POST /api/tenant/tickets - Create ticket as tenant
// ============================================================================

export const POST = withPermissionAndDB("maintenance_requests")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const body = await parseRequestBody(request);
      if (!body.success) {
        return createErrorResponse(body.error!, 400);
      }

      const ticketData = {
        ...body.data,
        tenantId: user.id,
        createdBy: {
          userId: user.id,
          role: user.originalRole,
        },
      };

      const validation = validateSchema(ticketSchema, ticketData);
      if (!validation.success) {
        return createErrorResponse(validation.errors.join(", "), 400);
      }

      const mongoose = (await import("mongoose")).default;
      if (mongoose.connection.readyState !== 1) {
        const { mysqlQuery } = await import("@/lib/mysql");
        const { v4: uuidv4 } = await import("uuid");
        const ticketId = `tkt_${uuidv4().substring(0, 12)}`;
        const ticketNum = `TKT-${Math.floor(1000 + Math.random() * 9000)}`;
        const now = new Date();

        await mysqlQuery(
          `INSERT INTO tickets (id, ticketNumber, tenantId, propertyId, unitId, title, description, category, priority, status, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ticketId,
            ticketNum,
            user.id,
            body.data.propertyId || null,
            body.data.unitId || null,
            body.data.title || "Ticket",
            body.data.description || "",
            body.data.category || "GENERAL",
            body.data.priority || "MEDIUM",
            "OPEN",
            now,
            now,
          ]
        );

        return createSuccessResponse(
          {
            id: ticketId,
            _id: ticketId,
            ticketNumber: ticketNum,
            tenantId: user.id,
            propertyId: body.data.propertyId,
            unitId: body.data.unitId,
            title: body.data.title,
            description: body.data.description,
            category: body.data.category,
            priority: body.data.priority,
            status: "OPEN",
            createdAt: now,
            updatedAt: now,
          },
          "Ticket created successfully"
        );
      }

      const attachments = validation.data.attachments ?? [];
      const { documentLinks, valid } = classifyTicketAttachments(attachments);
      if (!valid) {
        return createErrorResponse("Invalid ticket attachment", 400);
      }
      // Only tenant-document links carry access control; verify ownership of
      // any that were referenced. Plain uploaded-image URLs need no such check.
      if (
        documentLinks.length > 0 &&
        !(await tenantCanReferenceAllDocuments(user.id, documentLinks))
      ) {
        return createErrorResponse(
          "Ticket attachments must be documents available to you",
          403
        );
      }

      if (validation.data.propertyId) {
        const activeLease = await Lease.exists({
          tenantId: user.id,
          propertyId: validation.data.propertyId,
          ...(validation.data.unitId ? { unitId: validation.data.unitId } : {}),
          status: "active",
          deletedAt: null,
        });
        if (!activeLease) {
          return createErrorResponse(
            "Tickets for a property or unit require an active lease",
            403
          );
        }
      }

      const ticket = await Ticket.create({
        ...validation.data,
        status: TicketStatus.OPEN,
      });

      const populated = await Ticket.findById(ticket._id)
        .populate("propertyId", "name address")
        .populate("tenantId", "firstName lastName email avatar")
        .populate("createdBy.userId", "firstName lastName email avatar");

      return createSuccessResponse(populated, "Ticket created successfully");
    } catch (error) {
      return handleApiError(error);
    }
  }
);
