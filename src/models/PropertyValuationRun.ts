import mongoose, { Model, Schema, Types } from "mongoose";

export interface IPropertyValuationRun {
  _id: Types.ObjectId;
  organizationKey: string;
  propertyId: Types.ObjectId;
  createdBy: Types.ObjectId;
  valuationDate: Date;
  currency: string;
  calculationVersion: string;
  snapshot: unknown;
  results: unknown;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IPropertyValuationRun>(
  {
    organizationKey: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    valuationDate: { type: Date, required: true, index: true },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    calculationVersion: { type: String, required: true, maxlength: 80 },
    snapshot: { type: Schema.Types.Mixed, required: true },
    results: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);

schema.index({ organizationKey: 1, propertyId: 1, createdAt: -1 });

const PropertyValuationRun: Model<IPropertyValuationRun> =
  mongoose.models.PropertyValuationRun ||
  mongoose.model<IPropertyValuationRun>("PropertyValuationRun", schema);

export default PropertyValuationRun;
