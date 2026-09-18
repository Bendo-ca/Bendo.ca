import mongoose, { Model, Schema, Types } from "mongoose";

export interface IFinancialBudgetLine {
  categoryId: Types.ObjectId;
  classification: string;
  monthlyMinor: number[];
  notes?: string;
}

export interface IFinancialBudget {
  _id: Types.ObjectId;
  organizationKey: string;
  propertyId?: Types.ObjectId;
  year: number;
  name: string;
  version: number;
  status: "draft" | "approved" | "archived";
  currency: string;
  lines: IFinancialBudgetLine[];
  notes?: string;
  createdBy: Types.ObjectId;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  copiedFromId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const lineSchema = new Schema<IFinancialBudgetLine>(
  {
    categoryId: { type: Schema.Types.ObjectId, ref: "FinancialCategory", required: true },
    classification: { type: String, required: true },
    monthlyMinor: {
      type: [Number],
      required: true,
      validate: [
        (values: number[]) =>
          values.length === 12 &&
          values.every((value) => Number.isSafeInteger(value) && value >= 0),
        "A budget line requires 12 non-negative monthly amounts",
      ],
    },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false },
);

const schema = new Schema<IFinancialBudget>(
  {
    organizationKey: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", index: true },
    year: { type: Number, required: true, min: 2000, max: 2200, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    version: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ["draft", "approved", "archived"], default: "draft", index: true },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    lines: { type: [lineSchema], default: [] },
    notes: { type: String, trim: true, maxlength: 2000 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    approvedAt: Date,
    copiedFromId: { type: Schema.Types.ObjectId, ref: "FinancialBudget" },
  },
  { timestamps: true },
);

schema.index(
  { organizationKey: 1, propertyId: 1, year: 1, version: 1 },
  { unique: true },
);

const FinancialBudget: Model<IFinancialBudget> =
  mongoose.models.FinancialBudget ||
  mongoose.model<IFinancialBudget>("FinancialBudget", schema);
export default FinancialBudget;
