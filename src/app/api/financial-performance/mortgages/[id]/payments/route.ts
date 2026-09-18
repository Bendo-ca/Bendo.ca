import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { Mortgage, MortgagePayment } from "@/models";
import {
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { requirePropertyAccess, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { toMinorUnits } from "@/lib/finance/money";
import { auditService } from "@/lib/audit-service";
import { AuditAction, AuditCategory } from "@/models/AuditLog";

type RouteContext = { params: Promise<{ id: string }> };
const amount = z.coerce.number().min(0).max(1_000_000_000);
const schema = z.object({
  scheduledDate: z.coerce.date(),
  paymentDate: z.coerce.date().optional(),
  total: amount,
  principal: amount,
  interest: amount,
  fees: amount.default(0),
  propertyTaxEscrow: amount.default(0),
  insuranceEscrow: amount.default(0),
  additionalPrincipal: amount.default(0),
  status: z.enum(["scheduled", "paid", "partial", "overdue"]).default("paid"),
  valueKind: z.enum(["actual", "projected", "estimated", "imported"]).default("actual"),
  source: z.string().trim().min(1).max(60).default("manual"),
  notes: z.string().trim().max(2000).optional(),
  attachmentIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).max(20).default([]),
});

export const POST = withPermissionAndDB("financial_mortgage_manage")(
  async (user: AuthenticatedAccessUser, request: NextRequest, context: RouteContext) => {
    try {
      if (!Types.ObjectId.isValid(user.id)) return createErrorResponse("Financial user identity is not linked", 409);
      const { id } = await context.params;
      if (!Types.ObjectId.isValid(id)) return createErrorResponse("Mortgage not found", 404);
      const mortgage = await Mortgage.findOne({ _id: id, organizationKey: SINGLE_COMPANY_KEY });
      if (!mortgage) return createErrorResponse("Mortgage not found", 404);
      await requirePropertyAccess(user, String(mortgage.propertyId));
      const parsed = schema.safeParse(await request.json());
      if (!parsed.success) return createErrorResponse(parsed.error.issues[0]?.message || "Invalid mortgage payment", 400);
      const data = parsed.data;
      const values = {
        totalMinor: Number(toMinorUnits(data.total)),
        principalMinor: Number(toMinorUnits(data.principal)),
        interestMinor: Number(toMinorUnits(data.interest)),
        feesMinor: Number(toMinorUnits(data.fees)),
        propertyTaxEscrowMinor: Number(toMinorUnits(data.propertyTaxEscrow)),
        insuranceEscrowMinor: Number(toMinorUnits(data.insuranceEscrow)),
        additionalPrincipalMinor: Number(toMinorUnits(data.additionalPrincipal)),
      };
      const allocated = values.principalMinor + values.interestMinor + values.feesMinor + values.propertyTaxEscrowMinor + values.insuranceEscrowMinor + values.additionalPrincipalMinor;
      if (allocated !== values.totalMinor) return createErrorResponse("Principal, interest, fees, and escrow must equal the total payment", 400);
      if (data.status === "paid" && !data.paymentDate) return createErrorResponse("Paid mortgage payments require a payment date", 400);
      const payment = await MortgagePayment.create({
        ...data,
        ...values,
        organizationKey: SINGLE_COMPANY_KEY,
        propertyId: mortgage.propertyId,
        mortgageId: mortgage._id,
        createdBy: user.id,
      });
      if (data.status === "paid") {
        mortgage.currentPrincipalMinor = Math.max(
          0,
          mortgage.currentPrincipalMinor - values.principalMinor - values.additionalPrincipalMinor,
        );
        mortgage.lastPaymentDate = data.paymentDate;
        mortgage.updatedBy = new Types.ObjectId(user.id);
        await mortgage.save();
      }
      await auditService.logEvent(
        {
          category: AuditCategory.FINANCIAL_MANAGEMENT,
          action: AuditAction.CREATE,
          description: "Mortgage payment recorded",
          resourceType: "mortgage_payment",
          resourceId: String(payment._id),
          newValues: payment.toObject(),
          tags: ["financial", "mortgage", "payment"],
        },
        auditService.extractContextFromRequest(request, user),
      );
      return createSuccessResponse(payment, "Mortgage payment recorded", 201);
    } catch (error) {
      return handleApiError(error);
    }
  },
);
