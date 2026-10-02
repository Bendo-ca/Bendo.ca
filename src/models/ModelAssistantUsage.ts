import mongoose, { Model, Schema, Types } from "mongoose";

export interface IModelAssistantUsage {
  _id: Types.ObjectId;
  scope: "global" | "user";
  scopeKey: string;
  day: string;
  requests: number;
  tokens: number;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IModelAssistantUsage>(
  {
    scope: { type: String, enum: ["global", "user"], required: true, index: true },
    scopeKey: { type: String, required: true, index: true },
    day: { type: String, required: true, index: true },
    requests: { type: Number, default: 0, min: 0 },
    tokens: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

schema.index({ scope: 1, scopeKey: 1, day: 1 }, { unique: true });

const ModelAssistantUsage: Model<IModelAssistantUsage> =
  mongoose.models.ModelAssistantUsage ||
  mongoose.model<IModelAssistantUsage>("ModelAssistantUsage", schema);

export default ModelAssistantUsage;
