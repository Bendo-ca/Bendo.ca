import mongoose, { Model, Schema } from "mongoose";
import { PROPERTY_SECTORS, type PropertySector } from "@/lib/platform/catalog";

/** Enregistrement d'exploitation défini par le profil du secteur (bon de travail, assemblée, quai, incident…). */
export interface ISectorRecord extends mongoose.Document {
  organizationId: mongoose.Types.ObjectId;
  sector: PropertySector;
  kind: string;
  propertyId?: mongoose.Types.ObjectId;
  spaceId?: mongoose.Types.ObjectId;
  agreementId?: mongoose.Types.ObjectId;
  partyId?: mongoose.Types.ObjectId;
  title: string;
  status: string;
  data: Record<string, unknown>;
  /** Copie de la date principale (ISO) pour trier et filtrer sans ouvrir `data`. */
  sortDate?: Date;
  /** Identité de l'enregistrement d'origine quand cette fiche en est la copie (outil de copie du résidentiel). */
  legacyRef?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const SectorRecordSchema = new Schema<ISectorRecord>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    sector: { type: String, enum: PROPERTY_SECTORS, required: true },
    kind: { type: String, required: true, trim: true, maxlength: 60 },
    propertyId: { type: Schema.Types.ObjectId, ref: "SectorProperty" },
    spaceId: { type: Schema.Types.ObjectId, ref: "SectorSpace" },
    agreementId: { type: Schema.Types.ObjectId, ref: "SectorAgreement" },
    partyId: { type: Schema.Types.ObjectId, ref: "SectorParty" },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    status: { type: String, required: true, trim: true, maxlength: 40 },
    data: { type: Schema.Types.Mixed, default: {} },
    sortDate: { type: Date },
    legacyRef: { type: String, trim: true, maxlength: 120 },
    createdBy: { type: String, required: true },
  },
  { collection: "sector_records", timestamps: true, minimize: false },
);

SectorRecordSchema.index({ organizationId: 1, sector: 1, kind: 1, status: 1, sortDate: -1 });
// Une fiche copiée par enregistrement d'origine, par organisation (les enregistrements créés dans le moteur n'ont pas de référence).
SectorRecordSchema.index({ organizationId: 1, legacyRef: 1 }, { unique: true, partialFilterExpression: { legacyRef: { $type: "string" } } });

export default (mongoose.models.SectorRecord as Model<ISectorRecord>) || mongoose.model<ISectorRecord>("SectorRecord", SectorRecordSchema);
