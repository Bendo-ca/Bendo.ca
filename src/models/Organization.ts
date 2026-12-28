import mongoose, { Model, Schema } from "mongoose";
import { PROPERTY_SECTORS, type ModuleId, type PropertySector } from "@/lib/platform/catalog";
import { DEFAULT_PLAN, PLAN_TIERS, type PlanTier } from "@/lib/platform/plans";

export interface IOrganization extends mongoose.Document {
  name: string;
  legalName?: string;
  countryCode: string;
  baseCurrency: string;
  enabledSectors: PropertySector[];
  enabledModules: ModuleId[];
  /** Abonnement. Défini à la main tant que la facturation vérifiée n'est pas branchée. */
  plan: PlanTier;
  /** Secteurs supplémentaires achetés avec le plan Essentiel. */
  extraSectorSlots: number;
  status: "active" | "suspended";
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    legalName: { type: String, trim: true, maxlength: 255 },
    countryCode: { type: String, required: true, trim: true, uppercase: true, minlength: 2, maxlength: 2, default: "CA" },
    baseCurrency: { type: String, required: true, trim: true, uppercase: true, minlength: 3, maxlength: 3, default: "CAD" },
    enabledSectors: { type: [String], enum: PROPERTY_SECTORS, default: ["residential"] },
    enabledModules: { type: [String], default: [] },
    plan: { type: String, enum: PLAN_TIERS, default: DEFAULT_PLAN },
    extraSectorSlots: { type: Number, min: 0, max: 7, default: 0 },
    status: { type: String, enum: ["active", "suspended"], default: "active", index: true },
  },
  { collection: "organizations", timestamps: true },
);

OrganizationSchema.index({ status: 1, name: 1 });

export default (mongoose.models.Organization as Model<IOrganization>) || mongoose.model<IOrganization>("Organization", OrganizationSchema);
