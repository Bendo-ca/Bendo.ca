import mongoose, { Model, Schema, Types } from "mongoose";
import { FINANCIAL_CLASSIFICATIONS, type FinancialClassification } from "@/lib/finance/types";

export interface IRecurringFinancialEntry {
  _id: Types.ObjectId;
  organizationKey: string;
  propertyId: Types.ObjectId;
  unitId?: Types.ObjectId;
  categoryId: Types.ObjectId;
  classification: FinancialClassification;
  description: string;
  amountBeforeTaxMinor: number;
  taxMinor: number;
  totalMinor: number;
  currency: string;
  frequency: "weekly" | "biweekly" | "semimonthly" | "monthly" | "quarterly" | "annual";
  startDate: Date;
  endDate?: Date;
  nextGenerationDate: Date;
  lastGeneratedDate?: Date;
  creationMode: "draft" | "posted";
  status: "active" | "paused";
  createdBy: Types.ObjectId;
}

const money = { type: Number, required: true, min: 0, validate: Number.isSafeInteger };
const schema = new Schema<IRecurringFinancialEntry>(
  {
    organizationKey: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    unitId: Schema.Types.ObjectId,
    categoryId: { type: Schema.Types.ObjectId, ref: "FinancialCategory", required: true },
    classification: { type: String, enum: FINANCIAL_CLASSIFICATIONS, required: true },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    amountBeforeTaxMinor: money,
    taxMinor: { ...money, default: 0 },
    totalMinor: money,
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    frequency: { type: String, enum: ["weekly", "biweekly", "semimonthly", "monthly", "quarterly", "annual"], required: true },
    startDate: { type: Date, required: true },
    endDate: Date,
    nextGenerationDate: { type: Date, required: true, index: true },
    lastGeneratedDate: Date,
    creationMode: { type: String, enum: ["draft", "posted"], default: "draft" },
    status: { type: String, enum: ["active", "paused"], default: "active", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);
schema.index({ organizationKey: 1, status: 1, nextGenerationDate: 1 });

const RecurringFinancialEntry: Model<IRecurringFinancialEntry> =
  mongoose.models.RecurringFinancialEntry || mongoose.model<IRecurringFinancialEntry>("RecurringFinancialEntry", schema);
export default RecurringFinancialEntry;
