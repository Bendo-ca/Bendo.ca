import mongoose, { Model, Schema, Types } from "mongoose";

export interface ICashAccount {
  _id: Types.ObjectId;
  organizationKey: string;
  propertyId?: Types.ObjectId;
  name: string;
  institution?: string;
  accountLastFour?: string;
  currency: string;
  openingBalanceMinor: number;
  openingBalanceDate: Date;
  active: boolean;
  bankConnectionId?: Types.ObjectId;
  externalAccountId?: string;
  providerCurrentBalanceMinor?: number;
  providerBalanceDate?: Date;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ICashAccount>(
  {
    organizationKey: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    institution: { type: String, trim: true, maxlength: 120 },
    accountLastFour: { type: String, trim: true, match: /^\d{4}$/ },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    openingBalanceMinor: { type: Number, required: true, validate: Number.isSafeInteger },
    openingBalanceDate: { type: Date, required: true },
    active: { type: Boolean, default: true, index: true },
    bankConnectionId: { type: Schema.Types.ObjectId, ref: "BankConnection" },
    externalAccountId: { type: String, trim: true, maxlength: 200 },
    providerCurrentBalanceMinor: { type: Number, validate: Number.isSafeInteger },
    providerBalanceDate: Date,
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);
schema.index({ organizationKey: 1, propertyId: 1, active: 1 });
schema.index(
  { organizationKey: 1, bankConnectionId: 1, externalAccountId: 1 },
  { unique: true, partialFilterExpression: { externalAccountId: { $type: "string" } } },
);

const CashAccount: Model<ICashAccount> =
  mongoose.models.CashAccount || mongoose.model<ICashAccount>("CashAccount", schema);
export default CashAccount;
