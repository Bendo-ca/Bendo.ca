import mongoose, { Model, Schema, Types } from "mongoose";

export interface IModelAssistantTrainingTurn {
  _id: Types.ObjectId;
  schemaVersion: "bendo-ai-sft-v1";
  feature: "property_valuation";
  locale: "en" | "fr" | "unknown";
  userId: Types.ObjectId;
  userRole: string;
  propertyId: Types.ObjectId;
  propertyNameRedacted: string;
  conversationId: string;
  turnIndex: number;
  provider: "groq";
  model: string;
  calculationVersion: string;
  trainingAllowed: boolean;
  retentionClass: "temporary_support" | "training_candidate";
  piiRedactionVersion: string;
  messages: Array<{
    role: "system" | "user" | "assistant" | "tool";
    content: string;
    name?: string;
  }>;
  tools: Array<{
    name: string;
    arguments?: Record<string, unknown>;
    resultSummary?: Record<string, unknown>;
  }>;
  labels: {
    reviewed: boolean;
    approvedForTraining: boolean;
    quality?: "good" | "bad" | "needs_review";
    notes?: string;
  };
  usage: {
    estimatedInputTokens: number;
    providerTokens: number;
    toolCallCount: number;
  };
  metadata: {
    country: "CA";
    province: "QC";
    currency: "CAD";
    horizonYears: number[];
    missingDataFlags?: Record<string, unknown>;
  };
  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema = new Schema(
  {
    role: { type: String, enum: ["system", "user", "assistant", "tool"], required: true },
    content: { type: String, required: true, maxlength: 12000 },
    name: { type: String, trim: true, maxlength: 120 },
  },
  { _id: false },
);

const ToolSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    arguments: { type: Schema.Types.Mixed },
    resultSummary: { type: Schema.Types.Mixed },
  },
  { _id: false },
);

const schema = new Schema<IModelAssistantTrainingTurn>(
  {
    schemaVersion: { type: String, enum: ["bendo-ai-sft-v1"], required: true },
    feature: { type: String, enum: ["property_valuation"], required: true, index: true },
    locale: { type: String, enum: ["en", "fr", "unknown"], default: "unknown", index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    userRole: { type: String, required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    propertyNameRedacted: { type: String, required: true, maxlength: 200 },
    conversationId: { type: String, required: true, index: true },
    turnIndex: { type: Number, required: true, min: 0 },
    provider: { type: String, enum: ["groq"], required: true },
    model: { type: String, required: true },
    calculationVersion: { type: String, required: true },
    trainingAllowed: { type: Boolean, default: false, index: true },
    retentionClass: { type: String, enum: ["temporary_support", "training_candidate"], required: true, index: true },
    piiRedactionVersion: { type: String, required: true },
    messages: { type: [MessageSchema], default: [] },
    tools: { type: [ToolSchema], default: [] },
    labels: {
      reviewed: { type: Boolean, default: false, index: true },
      approvedForTraining: { type: Boolean, default: false, index: true },
      quality: { type: String, enum: ["good", "bad", "needs_review"] },
      notes: { type: String, maxlength: 2000 },
    },
    usage: {
      estimatedInputTokens: { type: Number, default: 0, min: 0 },
      providerTokens: { type: Number, default: 0, min: 0 },
      toolCallCount: { type: Number, default: 0, min: 0 },
    },
    metadata: {
      country: { type: String, enum: ["CA"], default: "CA" },
      province: { type: String, enum: ["QC"], default: "QC" },
      currency: { type: String, enum: ["CAD"], default: "CAD" },
      horizonYears: { type: [Number], default: [3, 5, 7, 10] },
      missingDataFlags: { type: Schema.Types.Mixed },
    },
  },
  { timestamps: true },
);

schema.index({ trainingAllowed: 1, "labels.approvedForTraining": 1, createdAt: -1 });
schema.index({ conversationId: 1, turnIndex: 1 }, { unique: true });

const ModelAssistantTrainingTurn: Model<IModelAssistantTrainingTurn> =
  mongoose.models.ModelAssistantTrainingTurn ||
  mongoose.model<IModelAssistantTrainingTurn>("ModelAssistantTrainingTurn", schema);

export default ModelAssistantTrainingTurn;
