import mongoose, { Model, Schema } from "mongoose";

/** Separate from existing organizations so legacy workspaces remain unchanged. */
export interface IOrganizationOnboarding extends mongoose.Document {
  creatorId: string;
  active: boolean;
  organizationId?: mongoose.Types.ObjectId;
  organizationName?: string;
  legalName?: string;
  businessEmail?: string;
  countryCode?: string;
  baseCurrency?: string;
  organizationComplete: boolean;
  industries: string[];
  portfolioComplete: boolean;
  estimatedProperties?: number;
  estimatedUnits?: number;
  subscriptionAuthorized: boolean;
  importComplete: boolean;
  completedAt?: Date;
}

const schema = new Schema<IOrganizationOnboarding>(
  {
    creatorId: { type: String, required: true, immutable: true },
    active: { type: Boolean, default: true, required: true },
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization" },
    organizationName: { type: String, trim: true, minlength: 2, maxlength: 160 },
    legalName: { type: String, trim: true, maxlength: 255 },
    businessEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
    countryCode: { type: String, trim: true, uppercase: true, match: /^[A-Z]{2}$/ },
    baseCurrency: { type: String, trim: true, uppercase: true, match: /^[A-Z]{3}$/ },
    organizationComplete: { type: Boolean, default: false },
    industries: { type: [String], default: [] },
    portfolioComplete: { type: Boolean, default: false },
    estimatedProperties: { type: Number, min: 0, max: 1000000 },
    estimatedUnits: { type: Number, min: 0, max: 10000000 },
    subscriptionAuthorized: { type: Boolean, default: false },
    importComplete: { type: Boolean, default: false },
    completedAt: { type: Date },
  },
  { timestamps: true, collection: "organization_onboarding" },
);

// A creator can resume at most one unfinished onboarding process.
schema.index({ creatorId: 1 }, { unique: true, partialFilterExpression: { active: true } });
schema.index({ organizationId: 1 }, { unique: true, partialFilterExpression: { organizationId: { $type: "objectId" } } });

export default (mongoose.models.OrganizationOnboarding as Model<IOrganizationOnboarding>) ||
  mongoose.model<IOrganizationOnboarding>("OrganizationOnboarding", schema);
