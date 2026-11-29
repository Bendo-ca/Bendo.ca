import mongoose, { Schema } from "mongoose";

const LeasingAgentProfileSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  agencyId: { type: Schema.Types.ObjectId, ref: "LeasingAgency", default: null, index: true },
  displayName: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, trim: true },
  title: { type: String, trim: true, maxlength: 100 },
  licenceOrRegistrationNumber: { type: String, trim: true, maxlength: 100 },
  verificationStatus: { type: String, enum: ["unverified", "pending", "verified", "rejected"], default: "unverified", index: true },
  status: { type: String, enum: ["active", "suspended"], default: "active", index: true },
}, { timestamps: true });
export default mongoose.models.LeasingAgentProfile || mongoose.model("LeasingAgentProfile", LeasingAgentProfileSchema);
