import mongoose, { Model, Schema, Types } from "mongoose";

export interface IVendor {
  _id: Types.ObjectId;
  organizationKey: string;
  name: string;
  contactName?: string;
  email?: string;
  phone?: string;
  taxNumber?: string;
  address?: string;
  categories: string[];
  active: boolean;
  notes?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IVendor>(
  {
    organizationKey: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    contactName: { type: String, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 40 },
    taxNumber: { type: String, trim: true, maxlength: 80 },
    address: { type: String, trim: true, maxlength: 500 },
    categories: { type: [String], default: [] },
    active: { type: Boolean, default: true, index: true },
    notes: { type: String, trim: true, maxlength: 2000 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);
schema.index({ organizationKey: 1, name: 1 }, { unique: true });

const Vendor: Model<IVendor> =
  mongoose.models.Vendor || mongoose.model<IVendor>("Vendor", schema);
export default Vendor;
