import mongoose, { Model, Schema, Types } from "mongoose";

export interface IUnitFinancialPeriod {
  _id: Types.ObjectId;
  organizationKey: string;
  propertyId: Types.ObjectId;
  unitId: Types.ObjectId;
  effectiveFrom: Date;
  effectiveTo?: Date;
  monthlyRentMinor: number;
  currency: string;
  rentable: boolean;
  source: "manual" | "lease" | "migration" | "import";
  notes?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IUnitFinancialPeriod>(
  {
    organizationKey: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    unitId: { type: Schema.Types.ObjectId, required: true, index: true },
    effectiveFrom: { type: Date, required: true, index: true },
    effectiveTo: Date,
    monthlyRentMinor: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    rentable: { type: Boolean, default: true },
    source: { type: String, enum: ["manual", "lease", "migration", "import"], required: true },
    notes: { type: String, trim: true, maxlength: 500 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

schema.index({ organizationKey: 1, propertyId: 1, unitId: 1, effectiveFrom: 1 }, { unique: true });
schema.index({ organizationKey: 1, propertyId: 1, effectiveFrom: 1, effectiveTo: 1 });

const UnitFinancialPeriod: Model<IUnitFinancialPeriod> =
  mongoose.models.UnitFinancialPeriod ||
  mongoose.model<IUnitFinancialPeriod>("UnitFinancialPeriod", schema);
export default UnitFinancialPeriod;
