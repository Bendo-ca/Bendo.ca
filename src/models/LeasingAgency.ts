import mongoose, { Schema } from "mongoose";

const LeasingAgencySchema = new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
  legalName: { type: String, required: true, trim: true, maxlength: 200 },
  displayName: { type: String, required: true, trim: true, maxlength: 120 },
  businessEmail: { type: String, required: true, trim: true, lowercase: true },
  phone: { type: String, trim: true },
  status: { type: String, enum: ["active", "suspended", "pending", "archived"], default: "pending", index: true },
  internalNotes: { type: String, maxlength: 3000 },
  licenceStatus: { type: String, enum: ["unverified", "pending", "verified", "rejected"], default: "unverified" },
}, { timestamps: true });
LeasingAgencySchema.index({ businessEmail: 1, status: 1 });
export default mongoose.models.LeasingAgency || mongoose.model("LeasingAgency", LeasingAgencySchema);
