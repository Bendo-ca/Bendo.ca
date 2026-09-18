import mongoose, { Model, Schema, Types } from "mongoose";

export interface IExchangeRate {
  _id: Types.ObjectId;
  organizationKey: string;
  baseCurrency: string;
  quoteCurrency: string;
  rateMicros: number;
  rateDate: Date;
  source: string;
  imported: boolean;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IExchangeRate>(
  {
    organizationKey: { type: String, required: true, index: true },
    baseCurrency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    quoteCurrency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    rateMicros: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    rateDate: { type: Date, required: true, index: true },
    source: { type: String, required: true, trim: true, maxlength: 120 },
    imported: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
schema.index({ organizationKey: 1, baseCurrency: 1, quoteCurrency: 1, rateDate: 1 }, { unique: true });

const ExchangeRate: Model<IExchangeRate> =
  mongoose.models.ExchangeRate || mongoose.model<IExchangeRate>("ExchangeRate", schema);
export default ExchangeRate;
