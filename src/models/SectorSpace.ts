import mongoose, { Model, Schema } from "mongoose";
import { PROPERTY_SECTORS, type PropertySector } from "@/lib/platform/catalog";
import { RATE_PERIODS, type RatePeriod } from "@/lib/sectors/types";

/** Espace louable : local, case, chambre, lit, fraction, quai… selon le secteur. */
export interface ISectorSpace extends mongoose.Document {
  organizationId: mongoose.Types.ObjectId;
  sector: PropertySector;
  propertyId: mongoose.Types.ObjectId;
  code: string;
  spaceType: string;
  areaSqft?: number;
  capacity: number;
  listRateCents: number;
  ratePeriod: RatePeriod;
  status: string;
  attributes: Record<string, unknown>;
  /** Enregistrement d'origine d'où cet espace a été copié (ex. « Property:<id>:unit:<id> »). */
  legacyRef?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

import { SPACE_STATUS_IDS } from "@/lib/sectors/space-statuses";

export const SPACE_STATUSES = SPACE_STATUS_IDS;

const SectorSpaceSchema = new Schema<ISectorSpace>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    sector: { type: String, enum: PROPERTY_SECTORS, required: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "SectorProperty", required: true },
    code: { type: String, required: true, trim: true, maxlength: 40 },
    spaceType: { type: String, required: true, trim: true, maxlength: 60 },
    areaSqft: { type: Number, min: 0 },
    capacity: { type: Number, min: 1, max: 1000, default: 1 },
    listRateCents: { type: Number, min: 0, default: 0 },
    ratePeriod: { type: String, enum: RATE_PERIODS, default: "month" },
    status: { type: String, enum: SPACE_STATUSES, default: "vacant" },
    attributes: { type: Schema.Types.Mixed, default: {} },
    legacyRef: { type: String, trim: true, maxlength: 120 },
    createdBy: { type: String, required: true },
  },
  { collection: "sector_spaces", timestamps: true, minimize: false },
);

SectorSpaceSchema.index({ organizationId: 1, sector: 1, propertyId: 1, code: 1 }, { unique: true });
SectorSpaceSchema.index({ organizationId: 1, sector: 1, status: 1 });
SectorSpaceSchema.index({ organizationId: 1, legacyRef: 1 }, { unique: true, partialFilterExpression: { legacyRef: { $type: "string" } } });

export default (mongoose.models.SectorSpace as Model<ISectorSpace>) || mongoose.model<ISectorSpace>("SectorSpace", SectorSpaceSchema);
