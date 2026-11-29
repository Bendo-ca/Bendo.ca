import mongoose, { Schema } from "mongoose";
export const LEASING_WORKFLOW_STAGES = ["inquiry", "viewing_requested", "viewing_scheduled", "application_started", "application_submitted", "documents_requested", "screening_in_progress", "manager_review", "approved", "declined", "lease_preparation", "lease_sent", "lease_signed", "withdrawn", "archived"] as const;
const ApplicantWorkflowSchema = new Schema({
  applicationId: { type: Schema.Types.ObjectId, ref: "Application", required: true, unique: true, index: true },
  assignedLeasingAgentId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
  assignedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  currentStage: { type: String, enum: LEASING_WORKFLOW_STAGES, default: "application_submitted", index: true },
  stageChangedAt: { type: Date, default: Date.now },
  privateNotes: [{ body: { type: String, maxlength: 4000 }, authorId: { type: Schema.Types.ObjectId, ref: "User" }, editedAt: Date, createdAt: { type: Date, default: Date.now } }],
}, { timestamps: true });
ApplicantWorkflowSchema.index({ assignedLeasingAgentId: 1, currentStage: 1 });
export default mongoose.models.ApplicantWorkflow || mongoose.model("ApplicantWorkflow", ApplicantWorkflowSchema);
