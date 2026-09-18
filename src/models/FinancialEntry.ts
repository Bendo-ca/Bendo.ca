import mongoose, { Model, Schema, Types } from "mongoose";
import {
  FINANCIAL_CLASSIFICATIONS,
  REPORTING_BASES,
  VALUE_KINDS,
  type FinancialClassification,
  type FinancialValueKind,
  type ReportingBasis,
} from "@/lib/finance/types";

export interface IFinancialEntry {
  _id: Types.ObjectId;
  organizationKey: string;
  propertyId: Types.ObjectId;
  unitId?: Types.ObjectId;
  leaseId?: Types.ObjectId;
  tenantId?: Types.ObjectId;
  vendorId?: Types.ObjectId;
  vendorName?: string;
  maintenanceRequestId?: Types.ObjectId;
  workOrderId?: Types.ObjectId;
  mortgageId?: Types.ObjectId;
  capitalProjectId?: Types.ObjectId;
  categoryId: Types.ObjectId;
  classification: FinancialClassification;
  transactionType: string;
  description: string;
  referenceNumber?: string;
  transactionDate: Date;
  dueDate?: Date;
  servicePeriodStart?: Date;
  servicePeriodEnd?: Date;
  paymentDate?: Date;
  amountBeforeTaxMinor: number;
  taxMinor: number;
  totalMinor: number;
  amountPaidMinor: number;
  currency: string;
  baseCurrency: string;
  exchangeRateMicros: number;
  exchangeRateDate?: Date;
  exchangeRateSource?: string;
  baseAmountBeforeTaxMinor: number;
  baseTaxMinor: number;
  baseTotalMinor: number;
  baseAmountPaidMinor: number;
  status: "draft" | "approved" | "posted" | "void" | "reversed";
  basis: ReportingBasis;
  valueKind: FinancialValueKind;
  source: string;
  sourceRecordId?: Types.ObjectId;
  paymentMethod?: string;
  attachmentIds: Types.ObjectId[];
  notes?: string;
  createdBy: Types.ObjectId;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  postedAt?: Date;
  voidedAt?: Date;
  reversalOfId?: Types.ObjectId;
  recurringKey?: string;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const money = { type: Number, required: true, min: 0, validate: Number.isSafeInteger };
const schema = new Schema<IFinancialEntry>(
  {
    organizationKey: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    unitId: Schema.Types.ObjectId,
    leaseId: { type: Schema.Types.ObjectId, ref: "Lease" },
    tenantId: { type: Schema.Types.ObjectId, ref: "User" },
    vendorId: Schema.Types.ObjectId,
    vendorName: { type: String, trim: true, maxlength: 160 },
    maintenanceRequestId: { type: Schema.Types.ObjectId, ref: "MaintenanceRequest" },
    workOrderId: { type: Schema.Types.ObjectId, ref: "WorkOrder" },
    mortgageId: { type: Schema.Types.ObjectId, ref: "Mortgage" },
    capitalProjectId: { type: Schema.Types.ObjectId, ref: "CapitalProject" },
    categoryId: { type: Schema.Types.ObjectId, ref: "FinancialCategory", required: true, index: true },
    classification: { type: String, enum: FINANCIAL_CLASSIFICATIONS, required: true, index: true },
    transactionType: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    referenceNumber: { type: String, trim: true, maxlength: 100 },
    transactionDate: { type: Date, required: true, index: true },
    dueDate: Date,
    servicePeriodStart: Date,
    servicePeriodEnd: Date,
    paymentDate: { type: Date, index: true },
    amountBeforeTaxMinor: money,
    taxMinor: { ...money, default: 0 },
    totalMinor: money,
    amountPaidMinor: { ...money, default: 0 },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    baseCurrency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3, default: "CAD" },
    exchangeRateMicros: { type: Number, required: true, min: 1, validate: Number.isSafeInteger, default: 1_000_000 },
    exchangeRateDate: Date,
    exchangeRateSource: { type: String, trim: true, maxlength: 120 },
    baseAmountBeforeTaxMinor: { ...money, default: 0 },
    baseTaxMinor: { ...money, default: 0 },
    baseTotalMinor: { ...money, default: 0 },
    baseAmountPaidMinor: { ...money, default: 0 },
    status: {
      type: String,
      enum: ["draft", "approved", "posted", "void", "reversed"],
      default: "draft",
      index: true,
    },
    basis: { type: String, enum: REPORTING_BASES, required: true },
    valueKind: { type: String, enum: VALUE_KINDS, default: "actual", index: true },
    source: { type: String, required: true, trim: true, maxlength: 60 },
    sourceRecordId: Schema.Types.ObjectId,
    paymentMethod: { type: String, trim: true, maxlength: 60 },
    attachmentIds: [{ type: Schema.Types.ObjectId, ref: "Document" }],
    notes: { type: String, trim: true, maxlength: 2000 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    approvedAt: Date,
    postedAt: Date,
    voidedAt: Date,
    reversalOfId: { type: Schema.Types.ObjectId, ref: "FinancialEntry" },
    recurringKey: { type: String, trim: true },
    deletedAt: Date,
  },
  { timestamps: true },
);

schema.index({ organizationKey: 1, propertyId: 1, transactionDate: -1 });
schema.index({ organizationKey: 1, propertyId: 1, paymentDate: -1 });
schema.index({ organizationKey: 1, classification: 1, status: 1 });
schema.index(
  { organizationKey: 1, recurringKey: 1, transactionDate: 1 },
  { unique: true, partialFilterExpression: { recurringKey: { $type: "string" } } },
);

const FinancialEntry: Model<IFinancialEntry> =
  mongoose.models.FinancialEntry ||
  mongoose.model<IFinancialEntry>("FinancialEntry", schema);

export default FinancialEntry;
