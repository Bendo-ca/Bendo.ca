import mongoose, { Model, Schema } from "mongoose";
import { PROPERTY_SECTORS, type PropertySector } from "@/lib/workspaces/catalog";

export interface IOrganizationMember extends mongoose.Document {
  organizationId: mongoose.Types.ObjectId;
  userId: string;
  role: string;
  allowedSectors: PropertySector[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationMemberSchema = new Schema<IOrganizationMember>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    // Kept as a string because Better Auth's MySQL user IDs and legacy Mongo
    // ObjectIds must coexist during the authentication migration.
    userId: { type: String, required: true, trim: true, index: true },
    role: { type: String, required: true, trim: true, maxlength: 100 },
    allowedSectors: { type: [String], enum: PROPERTY_SECTORS, default: [] },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: "organization_members" },
);

OrganizationMemberSchema.index({ organizationId: 1, userId: 1 }, { unique: true });
OrganizationMemberSchema.index({ userId: 1, isActive: 1 });

export default (mongoose.models.OrganizationMember as Model<IOrganizationMember>) ||
  mongoose.model<IOrganizationMember>("OrganizationMember", OrganizationMemberSchema);
