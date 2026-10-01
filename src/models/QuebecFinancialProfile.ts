import mongoose, { Model, Schema, Types } from "mongoose";
import { QUEBEC_TAX_CLASSES, type QuebecTaxClass } from "@/lib/finance/quebec-toolkit";

export interface IQuebecFinancialProfile {
  _id: Types.ObjectId;
  organizationKey: string;
  propertyId: Types.ObjectId;
  taxClass: QuebecTaxClass;
  taxClassConfirmedAt?: Date;
  taxClassConfirmedBy?: Types.ObjectId;
  insurancePolicyNumber?: string;
  insuranceProvider?: string;
  insuranceRenewalDate?: Date;
  insuranceDeductible?: number;
  insuranceCoverageType?: string;
  municipalTaxDueDate?: Date;
  schoolTaxDueDate?: Date;
  renewalNoticeLeadDays: number;
  renewalNoticeStatus?: "not_started" | "drafted" | "sent" | "responded" | "archived";
  renewalNoticeSentAt?: Date;
  renewalNoticeResponseDeadline?: Date;
  renewalNoticeDeliveryMethod?: string;
  gstQstRegistrationStatus?: "not_registered" | "registered" | "needs_review";
  gstQstTreatmentNotes?: string;
  attachmentIds: Types.ObjectId[];
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IQuebecFinancialProfile>(
  {
    organizationKey: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    taxClass: { type: String, enum: QUEBEC_TAX_CLASSES, required: true, default: "needs_review" },
    taxClassConfirmedAt: Date,
    taxClassConfirmedBy: { type: Schema.Types.ObjectId, ref: "User" },
    insurancePolicyNumber: { type: String, trim: true, maxlength: 120 },
    insuranceProvider: { type: String, trim: true, maxlength: 160 },
    insuranceRenewalDate: Date,
    insuranceDeductible: { type: Number, min: 0 },
    insuranceCoverageType: { type: String, trim: true, maxlength: 160 },
    municipalTaxDueDate: Date,
    schoolTaxDueDate: Date,
    renewalNoticeLeadDays: { type: Number, min: 0, max: 365, default: 90 },
    renewalNoticeStatus: { type: String, enum: ["not_started", "drafted", "sent", "responded", "archived"], default: "not_started" },
    renewalNoticeSentAt: Date,
    renewalNoticeResponseDeadline: Date,
    renewalNoticeDeliveryMethod: { type: String, trim: true, maxlength: 120 },
    gstQstRegistrationStatus: { type: String, enum: ["not_registered", "registered", "needs_review"], default: "needs_review" },
    gstQstTreatmentNotes: { type: String, trim: true, maxlength: 2000 },
    attachmentIds: [{ type: Schema.Types.ObjectId, ref: "Document" }],
    notes: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true },
);

schema.index({ organizationKey: 1, propertyId: 1 }, { unique: true });
schema.index({ organizationKey: 1, taxClass: 1 });
schema.index({ organizationKey: 1, insuranceRenewalDate: 1 });
schema.index({ organizationKey: 1, municipalTaxDueDate: 1 });
schema.index({ organizationKey: 1, schoolTaxDueDate: 1 });

const QuebecFinancialProfile: Model<IQuebecFinancialProfile> =
  mongoose.models.QuebecFinancialProfile ||
  mongoose.model<IQuebecFinancialProfile>("QuebecFinancialProfile", schema);

export default QuebecFinancialProfile;

let ensureIndexesPromise: Promise<void> | null = null;
export async function ensureQuebecFinancialProfileIndexes(): Promise<void> {
  if (!ensureIndexesPromise) ensureIndexesPromise = QuebecFinancialProfile.syncIndexes().then(() => undefined);
  await ensureIndexesPromise;
}
