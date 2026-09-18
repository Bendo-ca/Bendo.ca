import { z } from "zod";
import { FINANCIAL_CLASSIFICATIONS, REPORTING_BASES, VALUE_KINDS } from "./types";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid record ID");
const money = z
  .union([z.string(), z.number()])
  .transform((value) => String(value))
  .refine((value) => /^\d+(?:\.\d{1,2})?$/.test(value), "Use a valid amount with up to two decimals");

export const financialEntrySchema = z
  .object({
    propertyId: objectId,
    unitId: objectId.optional(),
    leaseId: objectId.optional(),
    tenantId: objectId.optional(),
    vendorId: objectId.optional(),
    vendorName: z.string().trim().max(160).optional(),
    maintenanceRequestId: objectId.optional(),
    workOrderId: objectId.optional(),
    mortgageId: objectId.optional(),
    capitalProjectId: objectId.optional(),
    categoryId: objectId,
    classification: z.enum(FINANCIAL_CLASSIFICATIONS),
    transactionType: z.string().trim().min(1).max(60),
    description: z.string().trim().min(1).max(500),
    referenceNumber: z.string().trim().max(100).optional(),
    transactionDate: z.coerce.date(),
    dueDate: z.coerce.date().optional(),
    servicePeriodStart: z.coerce.date().optional(),
    servicePeriodEnd: z.coerce.date().optional(),
    paymentDate: z.coerce.date().optional(),
    amountBeforeTax: money,
    tax: money.default("0"),
    total: money,
    amountPaid: money.default("0"),
    currency: z.string().length(3).transform((value) => value.toUpperCase()),
    basis: z.enum(REPORTING_BASES),
    valueKind: z.enum(VALUE_KINDS).default("actual"),
    source: z.string().trim().min(1).max(60).default("manual"),
    paymentMethod: z.string().trim().max(60).optional(),
    attachmentIds: z.array(objectId).max(20).default([]),
    notes: z.string().trim().max(2000).optional(),
  })
  .superRefine((value, context) => {
    if (value.servicePeriodStart && value.servicePeriodEnd && value.servicePeriodEnd < value.servicePeriodStart) {
      context.addIssue({ code: "custom", path: ["servicePeriodEnd"], message: "Service period end must follow its start" });
    }
    if (value.classification === "rental_revenue" && (!value.leaseId || !value.tenantId)) {
      context.addIssue({ code: "custom", path: ["leaseId"], message: "Rental revenue requires a lease and tenant" });
    }
    if (["mortgage_principal", "mortgage_interest", "other_financing_cost"].includes(value.classification) && !value.mortgageId) {
      context.addIssue({ code: "custom", path: ["mortgageId"], message: "Financing entries require a mortgage" });
    }
    if (value.classification === "capital_expenditure" && !value.capitalProjectId) {
      context.addIssue({ code: "custom", path: ["capitalProjectId"], message: "Capital expenditures require a capital project" });
    }
    if (value.classification === "security_deposit_liability" && value.transactionType === "income") {
      context.addIssue({ code: "custom", path: ["classification"], message: "Security deposits cannot be recorded as ordinary revenue" });
    }
  });

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/),
  parentId: objectId.optional(),
  classification: z.enum(FINANCIAL_CLASSIFICATIONS),
  description: z.string().trim().max(500).optional(),
  defaultTaxTreatment: z.string().trim().max(80).optional(),
  displayOrder: z.number().int().min(0).max(10000).default(0),
});
