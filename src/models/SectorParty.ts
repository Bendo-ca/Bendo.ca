import mongoose, { Model, Schema } from "mongoose";
import { PROPERTY_SECTORS, type PropertySector } from "@/lib/platform/catalog";

/** Personne ou entreprise : locataire, résident, client, copropriétaire, étudiant, garant… */
export interface ISectorParty extends mongoose.Document {
  organizationId: mongoose.Types.ObjectId;
  sector: PropertySector;
  kind: string;
  name: string;
  email?: string;
  phone?: string;
  status: "active" | "archived";
  attributes: Record<string, unknown>;
  /** Compte de connexion rattaché à cette fiche (portail de l'occupant). Posé par l'invitation ou la copie, jamais par l'API ordinaire. */
  userId?: string;
  /** Enregistrement d'origine d'où cette fiche a été copiée (ex. « User:<id> »). */
  legacyRef?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const SectorPartySchema = new Schema<ISectorParty>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    sector: { type: String, enum: PROPERTY_SECTORS, required: true },
    kind: { type: String, required: true, trim: true, maxlength: 60 },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 40 },
    status: { type: String, enum: ["active", "archived"], default: "active" },
    attributes: { type: Schema.Types.Mixed, default: {} },
    userId: { type: String, trim: true, maxlength: 100 },
    legacyRef: { type: String, trim: true, maxlength: 120 },
    createdBy: { type: String, required: true },
  },
  { collection: "sector_parties", timestamps: true, minimize: false },
);

SectorPartySchema.index({ organizationId: 1, sector: 1, kind: 1, name: 1 });
SectorPartySchema.index({ userId: 1, status: 1 });
SectorPartySchema.index({ organizationId: 1, legacyRef: 1 }, { unique: true, partialFilterExpression: { legacyRef: { $type: "string" } } });

export default (mongoose.models.SectorParty as Model<ISectorParty>) || mongoose.model<ISectorParty>("SectorParty", SectorPartySchema);
