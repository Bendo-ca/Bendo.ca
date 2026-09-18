import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { CapitalProject, Property } from "@/models";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { requirePropertyAccess, resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { toMinorUnits } from "@/lib/finance/money";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory } from "@/models/AuditLog";

const schema = z.object({
  propertyId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  unitId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  name: z.string().trim().min(1).max(180),
  description: z.string().trim().max(2000).optional(),
  categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  status: z.enum(["draft", "planned", "approved", "in_progress", "on_hold", "completed", "cancelled"]).default("draft"),
  plannedStartDate: z.coerce.date().optional(),
  actualStartDate: z.coerce.date().optional(),
  plannedCompletionDate: z.coerce.date().optional(),
  actualCompletionDate: z.coerce.date().optional(),
  approvedBudget: z.coerce.number().min(0).default(0),
  committed: z.coerce.number().min(0).default(0),
  invoiced: z.coerce.number().min(0).default(0),
  paid: z.coerce.number().min(0).default(0),
  vendorId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  vendorName: z.string().trim().max(160).optional(),
  expectedUsefulLifeMonths: z.coerce.number().int().min(1).max(1200).optional(),
  capitalizationDate: z.coerce.date().optional(),
  depreciationMethod: z.string().trim().max(60).optional(),
  salvageValue: z.coerce.number().min(0).default(0),
  maintenanceRequestId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  workOrderId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  attachmentIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).max(20).default([]),
  notes: z.string().trim().max(2000).optional(),
}).superRefine((value, context) => {
  if (value.plannedStartDate && value.plannedCompletionDate && value.plannedCompletionDate < value.plannedStartDate) {
    context.addIssue({ code: "custom", path: ["plannedCompletionDate"], message: "Planned completion must follow the start date" });
  }
  if (value.actualStartDate && value.actualCompletionDate && value.actualCompletionDate < value.actualStartDate) {
    context.addIssue({ code: "custom", path: ["actualCompletionDate"], message: "Actual completion must follow the start date" });
  }
});

export const GET = withPermissionAndDB(["financial_property_view", "financial_management"])(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const propertyId = request.nextUrl.searchParams.get("propertyId");
      const scope = await resolvePropertyScope(user, propertyId ? [propertyId] : undefined);
      const projects = await CapitalProject.find({ organizationKey: SINGLE_COMPANY_KEY, propertyId: { $in: scope } })
        .populate("propertyId", "name")
        .sort({ status: 1, plannedCompletionDate: 1, createdAt: -1 })
        .lean();
      return createSuccessResponse(projects, "Capital projects retrieved");
    } catch (error) {
      return handleApiError(error);
    }
  },
);

export const POST = withPermissionAndDB("financial_capital_manage")(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
      const parsed = schema.safeParse(await request.json());
      if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid capital project", 400);
      const data = parsed.data;
      const propertyId = await requirePropertyAccess(user, data.propertyId);
      const property = await Property.findById(propertyId).select("units._id").lean();
      if (data.unitId && !property?.units?.some((unit) => String(unit._id) === data.unitId)) {
        return createErrorResponse("Unit does not belong to the selected property", 400);
      }
      const project = await CapitalProject.create({
        ...data,
        organizationKey: SINGLE_COMPANY_KEY,
        propertyId,
        approvedBudgetMinor: Number(toMinorUnits(data.approvedBudget)),
        committedMinor: Number(toMinorUnits(data.committed)),
        invoicedMinor: Number(toMinorUnits(data.invoiced)),
        paidMinor: Number(toMinorUnits(data.paid)),
        salvageValueMinor: Number(toMinorUnits(data.salvageValue)),
        createdBy: user.id,
      });
      await auditService.logEvent(
        {
          category: AuditCategory.FINANCIAL_MANAGEMENT,
          action: AuditAction.CREATE,
          description: "Capital project created",
          resourceType: "capital_project",
          resourceId: String(project._id),
          newValues: project.toObject(),
          tags: ["financial", "capital_project"],
        },
        auditService.extractContextFromRequest(request, user),
      );
      return createSuccessResponse(project, "Capital project created", 201);
    } catch (error) {
      return handleApiError(error);
    }
  },
);
