import mongoose, { Model, Schema, Types } from "mongoose";

export interface IMortgage {
  _id: Types.ObjectId;
  organizationKey: string;
  propertyId: Types.ObjectId;
  lenderName: string;
  name: string;
  accountLastFour?: string;
  originalPrincipalMinor: number;
  currentPrincipalMinor: number;
  annualRateBasisPoints: number;
  interestType: "fixed" | "variable";
  compoundingConvention: "monthly" | "semi_annual_not_in_advance" | "annual";
  paymentFrequency: string;
  customPaymentsPerYear?: number;
  regularPaymentMinor: number;
  amortizationMonths: number;
  originalTermMonths: number;
  startDate: Date;
  termMaturityDate: Date;
  renewalDate?: Date;
  firstPaymentDate: Date;
  lastPaymentDate?: Date;
  status: "draft" | "active" | "paid_off" | "refinanced" | "closed";
  currency: string;
  prepaymentDetails?: string;
  escrowMinor: number;
  insuranceIncludedMinor: number;
  propertyTaxIncludedMinor: number;
  notes?: string;
  attachmentIds: Types.ObjectId[];
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const minor = { type: Number, min: 0, validate: Number.isSafeInteger };
const schema = new Schema<IMortgage>(
  {
    organizationKey: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    lenderName: { type: String, required: true, trim: true, maxlength: 160 },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    accountLastFour: { type: String, trim: true, match: /^\d{4}$/ },
    originalPrincipalMinor: { ...minor, required: true },
    currentPrincipalMinor: { ...minor, required: true },
    annualRateBasisPoints: { type: Number, required: true, min: 0, max: 100000, validate: Number.isSafeInteger },
    interestType: { type: String, enum: ["fixed", "variable"], required: true },
    compoundingConvention: {
      type: String,
      enum: ["monthly", "semi_annual_not_in_advance", "annual"],
      required: true,
    },
    paymentFrequency: {
      type: String,
      enum: ["weekly", "accelerated_weekly", "biweekly", "accelerated_biweekly", "semimonthly", "monthly", "quarterly", "annual", "custom"],
      required: true,
    },
    customPaymentsPerYear: { type: Number, min: 1, max: 366 },
    regularPaymentMinor: { ...minor, required: true },
    amortizationMonths: { type: Number, required: true, min: 1, max: 600 },
    originalTermMonths: { type: Number, required: true, min: 1, max: 600 },
    startDate: { type: Date, required: true },
    termMaturityDate: { type: Date, required: true, index: true },
    renewalDate: Date,
    firstPaymentDate: { type: Date, required: true },
    lastPaymentDate: Date,
    status: { type: String, enum: ["draft", "active", "paid_off", "refinanced", "closed"], default: "draft", index: true },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    prepaymentDetails: { type: String, trim: true, maxlength: 2000 },
    escrowMinor: { ...minor, default: 0 },
    insuranceIncludedMinor: { ...minor, default: 0 },
    propertyTaxIncludedMinor: { ...minor, default: 0 },
    notes: { type: String, trim: true, maxlength: 2000 },
    attachmentIds: [{ type: Schema.Types.ObjectId, ref: "Document" }],
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

schema.index({ organizationKey: 1, propertyId: 1, status: 1 });
schema.index({ organizationKey: 1, renewalDate: 1 });

const Mortgage: Model<IMortgage> =
  mongoose.models.Mortgage || mongoose.model<IMortgage>("Mortgage", schema);
export default Mortgage;
