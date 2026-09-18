import mongoose, { Model, Schema, Types } from "mongoose";

export interface IBankTransaction {
  _id: Types.ObjectId;
  organizationKey: string;
  cashAccountId: Types.ObjectId;
  propertyId?: Types.ObjectId;
  providerTransactionId: string;
  transactionDate: Date;
  postedDate?: Date;
  description: string;
  amountMinor: number;
  currency: string;
  status: "pending" | "posted" | "removed";
  reconciliationStatus: "unmatched" | "matched" | "excluded";
  matchedSourceType?: string;
  matchedSourceId?: Types.ObjectId;
  importedAt: Date;
  source: "bank_feed" | "csv" | "manual";
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IBankTransaction>(
  {
    organizationKey: { type: String, required: true, index: true },
    cashAccountId: { type: Schema.Types.ObjectId, ref: "CashAccount", required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", index: true },
    providerTransactionId: { type: String, required: true, trim: true, maxlength: 160 },
    transactionDate: { type: Date, required: true, index: true },
    postedDate: Date,
    description: { type: String, required: true, trim: true, maxlength: 500 },
    amountMinor: { type: Number, required: true, validate: Number.isSafeInteger },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    status: { type: String, enum: ["pending", "posted", "removed"], default: "posted", index: true },
    reconciliationStatus: { type: String, enum: ["unmatched", "matched", "excluded"], default: "unmatched", index: true },
    matchedSourceType: { type: String, trim: true, maxlength: 60 },
    matchedSourceId: Schema.Types.ObjectId,
    importedAt: { type: Date, default: Date.now },
    source: { type: String, enum: ["bank_feed", "csv", "manual"], required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
schema.index({ organizationKey: 1, cashAccountId: 1, providerTransactionId: 1 }, { unique: true });
schema.index({ organizationKey: 1, propertyId: 1, transactionDate: -1 });

const BankTransaction: Model<IBankTransaction> =
  mongoose.models.BankTransaction ||
  mongoose.model<IBankTransaction>("BankTransaction", schema);
export default BankTransaction;
