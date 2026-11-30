import mongoose, { Schema } from "mongoose";

const LeasingInvitationSchema = new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  agencyId: { type: Schema.Types.ObjectId, ref: "LeasingAgency", default: null },
  email: { type: String, required: true, trim: true, lowercase: true, index: true },
  intendedRole: { type: String, enum: ["leasing_agent", "leasing_supervisor"], required: true },
  assignments: [{ propertyId: Schema.Types.ObjectId, unitId: Schema.Types.ObjectId, capabilities: [String], endsAt: Date }],
  invitedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  agentUserId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true, index: true },
  acceptedAt: { type: Date, default: null },
  revokedAt: { type: Date, default: null },
}, { timestamps: true });
LeasingInvitationSchema.index({ email: 1, ownerId: 1, revokedAt: 1, acceptedAt: 1 });
export default mongoose.models.LeasingInvitation || mongoose.model("LeasingInvitation", LeasingInvitationSchema);
