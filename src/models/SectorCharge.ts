import mongoose, { Model, Schema } from "mongoose";
import { PROPERTY_SECTORS, type PropertySector } from "@/lib/platform/catalog";
import { PAYMENT_METHODS, type ChargePayment } from "@/lib/sectors/charge-payments";

/** Montant à recevoir : loyer, frais communs, nuitée, taxe… `reference` rend la génération répétable sans doublon. */
export interface ISectorCharge extends mongoose.Document {
  organizationId: mongoose.Types.ObjectId;
  sector: PropertySector;
  propertyId?: mongoose.Types.ObjectId;
  spaceId?: mongoose.Types.ObjectId;
  agreementId?: mongoose.Types.ObjectId;
  partyId?: mongoose.Types.ObjectId;
  kind: string;
  description: string;
  amountCents: number;
  paidCents: number;
  dueDate: Date;
  status: "pending" | "paid" | "void";
  paidAt?: Date;
  reference?: string;
  /** Paiement fait par l'occupant depuis son portail : fournisseur (« simulated » seulement pour l'instant), reçu et compte payeur. */
  paymentProvider?: string;
  paymentReference?: string;
  paidByUserId?: string;
  /** Journal des paiements (ajouts seulement) ; absent sur les frais d'avant le journal. Voir lib/sectors/charge-payments.ts. */
  payments?: ChargePayment[];
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const ChargePaymentSchema = new Schema<ChargePayment>(
  {
    amountCents: { type: Number, required: true },
    paidOn: { type: Date },
    recordedAt: { type: Date, required: true },
    recordedBy: { type: String, required: true, maxlength: 100 },
    source: { type: String, enum: ["manual", "portal", "opening"], required: true },
    method: { type: String, enum: PAYMENT_METHODS },
  },
  { _id: false },
);

const SectorChargeSchema = new Schema<ISectorCharge>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    sector: { type: String, enum: PROPERTY_SECTORS, required: true },
    propertyId: { type: Schema.Types.ObjectId, ref: "SectorProperty" },
    spaceId: { type: Schema.Types.ObjectId, ref: "SectorSpace" },
    agreementId: { type: Schema.Types.ObjectId, ref: "SectorAgreement" },
    partyId: { type: Schema.Types.ObjectId, ref: "SectorParty" },
    kind: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    // Entier signé : les ajustements et remboursements sont négatifs.
    amountCents: { type: Number, required: true },
    paidCents: { type: Number, default: 0 },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: ["pending", "paid", "void"], default: "pending" },
    paidAt: { type: Date },
    reference: { type: String, trim: true, maxlength: 120 },
    paymentProvider: { type: String, trim: true, maxlength: 40 },
    paymentReference: { type: String, trim: true, maxlength: 120 },
    paidByUserId: { type: String, trim: true, maxlength: 100 },
    // Pas de tableau vide par défaut : son absence veut dire « avant le journal ».
    payments: { type: [ChargePaymentSchema], default: undefined },
    createdBy: { type: String, required: true },
  },
  { collection: "sector_charges", timestamps: true },
);

SectorChargeSchema.index({ organizationId: 1, sector: 1, status: 1, dueDate: 1 });
SectorChargeSchema.index({ organizationId: 1, agreementId: 1 });
SectorChargeSchema.index({ partyId: 1, status: 1 });
SectorChargeSchema.index({ organizationId: 1, sector: 1, "payments.paidOn": 1 });
SectorChargeSchema.index({ organizationId: 1, reference: 1 }, { unique: true, partialFilterExpression: { reference: { $type: "string" } } });

export default (mongoose.models.SectorCharge as Model<ISectorCharge>) || mongoose.model<ISectorCharge>("SectorCharge", SectorChargeSchema);
