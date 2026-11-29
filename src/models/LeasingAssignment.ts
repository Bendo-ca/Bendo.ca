import mongoose, { Schema } from "mongoose";

export const LEASING_CAPABILITIES = ["manage_listing_content", "reply_to_inquiries", "schedule_viewings", "move_workflow", "request_documents", "prepare_leases", "send_for_manager_approval", "invite_agents", "view_limited_screening", "approve_tenancy", "send_lease"] as const;

const LeasingAssignmentSchema = new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  agencyId: { type: Schema.Types.ObjectId, ref: "LeasingAgency", default: null },
  propertyId: { type: Schema.Types.ObjectId, ref: "Property", default: null, index: true },
  unitId: { type: Schema.Types.ObjectId, default: null, index: true },
  role: { type: String, enum: ["leasing_agent", "leasing_supervisor"], required: true },
  capabilities: [{ type: String, enum: LEASING_CAPABILITIES }],
  assignedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  startsAt: { type: Date, default: Date.now },
  endsAt: { type: Date, default: null, index: true },
  isActive: { type: Boolean, default: true, index: true },
  revokedAt: { type: Date, default: null },
}, { timestamps: true });
LeasingAssignmentSchema.index({ userId: 1, ownerId: 1, propertyId: 1, unitId: 1, isActive: 1 });
export default mongoose.models.LeasingAssignment || mongoose.model("LeasingAssignment", LeasingAssignmentSchema);
