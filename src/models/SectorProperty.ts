import mongoose, { Model, Schema } from "mongoose";
import { PROPERTY_SECTORS, type PropertySector } from "@/lib/platform/catalog";

/** Immeuble ou site d'un secteur. Toujours rattaché à une organisation : aucune requête ne doit omettre `organizationId`. */
export interface ISectorProperty extends mongoose.Document {
  organizationId: mongoose.Types.ObjectId;
  sector: PropertySector;
  name: string;
  code?: string;
  address: { street?: string; city?: string; province?: string; postalCode?: string; country?: string };
  areaSqft?: number;
  attributes: Record<string, unknown>;
  status: "active" | "archived";
  /** Enregistrement d'origine d'où cette fiche a été copiée (ex. « Property:<id> »). Posé par l'outil de copie, jamais par l'API. */
  legacyRef?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const SectorPropertySchema = new Schema<ISectorProperty>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    sector: { type: String, enum: PROPERTY_SECTORS, required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    code: { type: String, trim: true, maxlength: 40 },
    address: {
      street: { type: String, trim: true, maxlength: 200 },
      city: { type: String, trim: true, maxlength: 100 },
      province: { type: String, trim: true, maxlength: 100 },
      postalCode: { type: String, trim: true, maxlength: 20 },
      country: { type: String, trim: true, maxlength: 2, default: "CA" },
    },
    areaSqft: { type: Number, min: 0 },
    attributes: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ["active", "archived"], default: "active" },
    legacyRef: { type: String, trim: true, maxlength: 120 },
    createdBy: { type: String, required: true },
  },
  { collection: "sector_properties", timestamps: true, minimize: false },
);

SectorPropertySchema.index({ organizationId: 1, sector: 1, status: 1, name: 1 });
SectorPropertySchema.index({ organizationId: 1, legacyRef: 1 }, { unique: true, partialFilterExpression: { legacyRef: { $type: "string" } } });

export default (mongoose.models.SectorProperty as Model<ISectorProperty>) || mongoose.model<ISectorProperty>("SectorProperty", SectorPropertySchema);
