import mongoose, { Model, Schema } from "mongoose";
import { MODULE_IDS, type ModuleId } from "@/lib/platform/catalog";

export interface IModuleEntitlement extends mongoose.Document {
  organizationId: mongoose.Types.ObjectId;
  moduleId: ModuleId;
  source: "subscription" | "experimental" | "manual";
  enabled: boolean;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ModuleEntitlementSchema = new Schema<IModuleEntitlement>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    moduleId: { type: String, enum: MODULE_IDS, required: true },
    source: { type: String, enum: ["subscription", "experimental", "manual"], required: true },
    enabled: { type: Boolean, default: true },
    expiresAt: { type: Date },
  },
  { collection: "module_entitlements", timestamps: true },
);

ModuleEntitlementSchema.index({ organizationId: 1, moduleId: 1 }, { unique: true });
ModuleEntitlementSchema.index({ organizationId: 1, enabled: 1, expiresAt: 1 });

export default (mongoose.models.ModuleEntitlement as Model<IModuleEntitlement>) || mongoose.model<IModuleEntitlement>("ModuleEntitlement", ModuleEntitlementSchema);
