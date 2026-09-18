import mongoose, { Model, Schema, Types } from "mongoose";

export interface ICapitalProject {
  _id: Types.ObjectId;
  organizationKey: string;
  propertyId: Types.ObjectId;
  unitId?: Types.ObjectId;
  name: string;
  description?: string;
  categoryId?: Types.ObjectId;
  status: "draft" | "planned" | "approved" | "in_progress" | "on_hold" | "completed" | "cancelled";
  plannedStartDate?: Date;
  actualStartDate?: Date;
  plannedCompletionDate?: Date;
  actualCompletionDate?: Date;
  approvedBudgetMinor: number;
  committedMinor: number;
  invoicedMinor: number;
  paidMinor: number;
  vendorId?: Types.ObjectId;
  vendorName?: string;
  expectedUsefulLifeMonths?: number;
  capitalizationDate?: Date;
  depreciationMethod?: string;
  salvageValueMinor: number;
  maintenanceRequestId?: Types.ObjectId;
  workOrderId?: Types.ObjectId;
  attachmentIds: Types.ObjectId[];
  notes?: string;
  createdBy: Types.ObjectId;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const minor = { type: Number, min: 0, default: 0, validate: Number.isSafeInteger };
const schema = new Schema<ICapitalProject>(
  {
    organizationKey: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    unitId: Schema.Types.ObjectId,
    name: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, trim: true, maxlength: 2000 },
    categoryId: { type: Schema.Types.ObjectId, ref: "FinancialCategory" },
    status: {
      type: String,
      enum: ["draft", "planned", "approved", "in_progress", "on_hold", "completed", "cancelled"],
      default: "draft",
      index: true,
    },
    plannedStartDate: Date,
    actualStartDate: Date,
    plannedCompletionDate: Date,
    actualCompletionDate: Date,
    approvedBudgetMinor: minor,
    committedMinor: minor,
    invoicedMinor: minor,
    paidMinor: minor,
    vendorId: Schema.Types.ObjectId,
    vendorName: { type: String, trim: true, maxlength: 160 },
    expectedUsefulLifeMonths: { type: Number, min: 1, max: 1200 },
    capitalizationDate: Date,
    depreciationMethod: { type: String, trim: true, maxlength: 60 },
    salvageValueMinor: minor,
    maintenanceRequestId: { type: Schema.Types.ObjectId, ref: "MaintenanceRequest" },
    workOrderId: { type: Schema.Types.ObjectId, ref: "WorkOrder" },
    attachmentIds: [{ type: Schema.Types.ObjectId, ref: "Document" }],
    notes: { type: String, trim: true, maxlength: 2000 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    approvedAt: Date,
  },
  { timestamps: true },
);

schema.pre("validate", function (next) {
  const pairs: Array<[Date | undefined, Date | undefined, string]> = [
    [this.plannedStartDate, this.plannedCompletionDate, "Planned completion cannot precede the planned start"],
    [this.actualStartDate, this.actualCompletionDate, "Actual completion cannot precede the actual start"],
  ];
  for (const [start, end, message] of pairs) {
    if (start && end && end < start) return next(new Error(message));
  }
  next();
});

schema.index({ organizationKey: 1, propertyId: 1, status: 1 });
schema.index({ organizationKey: 1, plannedCompletionDate: 1 });

const CapitalProject: Model<ICapitalProject> =
  mongoose.models.CapitalProject ||
  mongoose.model<ICapitalProject>("CapitalProject", schema);
export default CapitalProject;
