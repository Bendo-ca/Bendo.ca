import mongoose, { Model, Schema, Types } from "mongoose";

export interface IBankConnection {
  _id: Types.ObjectId;
  organizationKey: string;
  provider: "plaid";
  externalConnectionId: string;
  accessTokenEncrypted: string;
  institutionId?: string;
  institutionName?: string;
  status: "active" | "attention" | "disconnected";
  lastSyncAt?: Date;
  syncCursor?: string;
  lastError?: string;
  createdBy: Types.ObjectId;
}

const schema = new Schema<IBankConnection>(
  {
    organizationKey: { type: String, required: true, index: true },
    provider: { type: String, enum: ["plaid"], required: true },
    externalConnectionId: { type: String, required: true, trim: true, maxlength: 200 },
    accessTokenEncrypted: { type: String, required: true, select: false },
    institutionId: { type: String, trim: true, maxlength: 100 },
    institutionName: { type: String, trim: true, maxlength: 160 },
    status: { type: String, enum: ["active", "attention", "disconnected"], default: "active" },
    lastSyncAt: Date,
    syncCursor: { type: String, maxlength: 500 },
    lastError: { type: String, maxlength: 1000 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);
schema.index({ organizationKey: 1, provider: 1, externalConnectionId: 1 }, { unique: true });

const BankConnection: Model<IBankConnection> =
  mongoose.models.BankConnection || mongoose.model<IBankConnection>("BankConnection", schema);
export default BankConnection;
