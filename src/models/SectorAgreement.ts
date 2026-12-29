import mongoose, { Model, Schema } from "mongoose";
import { PROPERTY_SECTORS, type PropertySector } from "@/lib/platform/catalog";
import { RATE_PERIODS, type RatePeriod } from "@/lib/sectors/types";

/** Bail, séjour, admission, location, propriété… : l'entente qui lie un occupant à un espace. */
export interface ISectorAgreement extends mongoose.Document {
  organizationId: mongoose.Types.ObjectId;
  sector: PropertySector;
  propertyId: mongoose.Types.ObjectId;
  spaceId: mongoose.Types.ObjectId;
  partyId?: mongoose.Types.ObjectId;
  partyName: string;
  agreementType: string;
  status: string;
  startDate: Date;
  endDate?: Date;
  rateCents: number;
  ratePeriod: RatePeriod;
  depositCents: number;
  terms: Record<string, unknown>;
  notes?: string;
  /** Enregistrement d'origine d'où cette entente a été copiée (ex. « Lease:<id> »). */
  legacyRef?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const SectorAgreementSchema = new Schema<ISectorAgreement>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    sector: { type: String, enum: PROPERTY_SECTORS, required: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "SectorProperty", required: true },
    spaceId: { type: Schema.Types.ObjectId, ref: "SectorSpace", required: true },
    partyId: { type: Schema.Types.ObjectId, ref: "SectorParty" },
    partyName: { type: String, required: true, trim: true, maxlength: 160 },
    agreementType: { type: String, required: true, trim: true, maxlength: 60 },
    status: { type: String, required: true, trim: true, maxlength: 40 },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    rateCents: { type: Number, min: 0, default: 0 },
    ratePeriod: { type: String, enum: RATE_PERIODS, default: "month" },
    depositCents: { type: Number, min: 0, default: 0 },
    terms: { type: Schema.Types.Mixed, default: {} },
    notes: { type: String, trim: true, maxlength: 4000 },
    legacyRef: { type: String, trim: true, maxlength: 120 },
    createdBy: { type: String, required: true },
  },
  { collection: "sector_agreements", timestamps: true, minimize: false },
);

SectorAgreementSchema.index({ organizationId: 1, sector: 1, status: 1, startDate: 1 });
SectorAgreementSchema.index({ organizationId: 1, spaceId: 1, startDate: 1 });
SectorAgreementSchema.index({ partyId: 1, status: 1 });
SectorAgreementSchema.index({ organizationId: 1, legacyRef: 1 }, { unique: true, partialFilterExpression: { legacyRef: { $type: "string" } } });

export default (mongoose.models.SectorAgreement as Model<ISectorAgreement>) || mongoose.model<ISectorAgreement>("SectorAgreement", SectorAgreementSchema);
