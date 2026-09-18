import mongoose, { Model, Schema, Types } from "mongoose";
import {
  FINANCIAL_CLASSIFICATIONS,
  type FinancialClassification,
} from "@/lib/finance/types";

export interface IFinancialCategory {
  _id: Types.ObjectId;
  organizationKey: string;
  name: string;
  code: string;
  parentId?: Types.ObjectId;
  classification: FinancialClassification;
  description?: string;
  defaultTaxTreatment?: string;
  active: boolean;
  system: boolean;
  displayOrder: number;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IFinancialCategory>(
  {
    organizationKey: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    parentId: { type: Schema.Types.ObjectId, ref: "FinancialCategory" },
    classification: {
      type: String,
      enum: FINANCIAL_CLASSIFICATIONS,
      required: true,
      index: true,
    },
    description: { type: String, trim: true, maxlength: 500 },
    defaultTaxTreatment: { type: String, trim: true, maxlength: 80 },
    active: { type: Boolean, default: true, index: true },
    system: { type: Boolean, default: false },
    displayOrder: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

schema.index({ organizationKey: 1, code: 1 }, { unique: true });
schema.index({ organizationKey: 1, classification: 1, active: 1 });

const FinancialCategory: Model<IFinancialCategory> =
  mongoose.models.FinancialCategory ||
  mongoose.model<IFinancialCategory>("FinancialCategory", schema);

export default FinancialCategory;
