import mongoose, { Model, Schema } from "mongoose";

export interface IFinancialAutomationState {
  key: string;
  nextRunAt: Date;
  leaseUntil?: Date;
  lastStartedAt?: Date;
  lastCompletedAt?: Date;
  lastError?: string;
}

const schema = new Schema<IFinancialAutomationState>(
  {
    key: { type: String, required: true, unique: true },
    nextRunAt: { type: Date, required: true, index: true },
    leaseUntil: Date,
    lastStartedAt: Date,
    lastCompletedAt: Date,
    lastError: { type: String, maxlength: 1000 },
  },
  { timestamps: true },
);
const FinancialAutomationState: Model<IFinancialAutomationState> =
  mongoose.models.FinancialAutomationState || mongoose.model<IFinancialAutomationState>("FinancialAutomationState", schema);
export default FinancialAutomationState;
