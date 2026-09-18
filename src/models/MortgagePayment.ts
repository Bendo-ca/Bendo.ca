import mongoose, { Model, Schema, Types } from "mongoose";

export interface IMortgagePayment {
  _id: Types.ObjectId;
  organizationKey: string;
  propertyId: Types.ObjectId;
  mortgageId: Types.ObjectId;
  scheduledDate: Date;
  paymentDate?: Date;
  totalMinor: number;
  principalMinor: number;
  interestMinor: number;
  feesMinor: number;
  propertyTaxEscrowMinor: number;
  insuranceEscrowMinor: number;
  additionalPrincipalMinor: number;
  openingBalanceMinor?: number;
  closingBalanceMinor?: number;
  status: "scheduled" | "paid" | "partial" | "overdue" | "void";
  valueKind: "actual" | "projected" | "estimated" | "imported";
  source: string;
  notes?: string;
  attachmentIds: Types.ObjectId[];
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const minor = { type: Number, min: 0, default: 0, validate: Number.isSafeInteger };
const schema = new Schema<IMortgagePayment>(
  {
    organizationKey: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    mortgageId: { type: Schema.Types.ObjectId, ref: "Mortgage", required: true, index: true },
    scheduledDate: { type: Date, required: true, index: true },
    paymentDate: { type: Date, index: true },
    totalMinor: { ...minor, required: true },
    principalMinor: minor,
    interestMinor: minor,
    feesMinor: minor,
    propertyTaxEscrowMinor: minor,
    insuranceEscrowMinor: minor,
    additionalPrincipalMinor: minor,
    openingBalanceMinor: minor,
    closingBalanceMinor: minor,
    status: { type: String, enum: ["scheduled", "paid", "partial", "overdue", "void"], required: true, index: true },
    valueKind: { type: String, enum: ["actual", "projected", "estimated", "imported"], required: true, index: true },
    source: { type: String, required: true, trim: true, maxlength: 60 },
    notes: { type: String, trim: true, maxlength: 2000 },
    attachmentIds: [{ type: Schema.Types.ObjectId, ref: "Document" }],
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

schema.pre("validate", function (next) {
  const allocated =
    this.principalMinor +
    this.interestMinor +
    this.feesMinor +
    this.propertyTaxEscrowMinor +
    this.insuranceEscrowMinor +
    this.additionalPrincipalMinor;
  if (allocated !== this.totalMinor) {
    next(new Error("Mortgage payment components must equal the total payment"));
    return;
  }
  next();
});

schema.index({ organizationKey: 1, mortgageId: 1, scheduledDate: 1 }, { unique: true });
schema.index({ organizationKey: 1, propertyId: 1, paymentDate: -1 });

const MortgagePayment: Model<IMortgagePayment> =
  mongoose.models.MortgagePayment ||
  mongoose.model<IMortgagePayment>("MortgagePayment", schema);
export default MortgagePayment;
