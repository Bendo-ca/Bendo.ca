import mongoose, { Model, Schema, Types } from "mongoose";

export interface IFinancialSettings {
  organizationKey: string;
  baseCurrency: string;
  timezone: string;
  taxTrackingEnabled: boolean;
  taxMode: "actual" | "user_entered" | "estimated";
  estimatedTaxRateBasisPoints?: number;
  updatedBy: Types.ObjectId;
}

const schema = new Schema<IFinancialSettings>(
  {
    organizationKey: { type: String, required: true, unique: true },
    baseCurrency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3, default: "CAD" },
    timezone: { type: String, required: true, default: "America/Toronto" },
    taxTrackingEnabled: { type: Boolean, default: false },
    taxMode: { type: String, enum: ["actual", "user_entered", "estimated"], default: "actual" },
    estimatedTaxRateBasisPoints: { type: Number, min: 0, max: 10000, validate: Number.isSafeInteger },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

const FinancialSettings: Model<IFinancialSettings> =
  mongoose.models.FinancialSettings || mongoose.model<IFinancialSettings>("FinancialSettings", schema);
export default FinancialSettings;
