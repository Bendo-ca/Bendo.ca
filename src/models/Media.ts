/**
 * PropertyPro - Media model
 *
 * One row per file uploaded through the Media library. Files themselves live in
 * the active storage backend (Cloudflare R2 or local disk); this collection is
 * the index that powers the searchable, paginated library UI regardless of
 * which provider a given file came from.
 */

import mongoose, { Schema, Model } from "mongoose";

export type MediaProvider = "cloudflare_r2" | "local";

export interface IMedia {
  _id: string;
  /** Stored (generated) file name. */
  filename: string;
  /** Original file name as uploaded by the user. */
  originalName: string;
  /** Public URL (absolute for R2, root-relative "/uploads/..." for local). */
  url: string;
  /** Storage backend this file lives on. */
  provider: MediaProvider;
  /** Provider key used to delete the underlying object. */
  objectKey: string;
  mimeType: string;
  /** File size in bytes. */
  size: number;
  width?: number;
  height?: number;
  uploadedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const MediaSchema = new Schema<IMedia>(
  {
    filename: { type: String, required: true, trim: true },
    originalName: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    provider: {
      type: String,
      enum: ["cloudflare_r2", "local"],
      required: true,
    },
    objectKey: { type: String, required: true },
    mimeType: { type: String, default: "application/octet-stream" },
    size: { type: Number, default: 0 },
    width: { type: Number },
    height: { type: Number },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  {
    timestamps: true,
    collection: "media",
  }
);

// Newest-first listing is the default view.
MediaSchema.index({ createdAt: -1 });
// Filter a user's own uploads / who uploaded what.
MediaSchema.index({ uploadedBy: 1, createdAt: -1 });

const Media: Model<IMedia> =
  (mongoose.models?.Media as Model<IMedia>) ||
  mongoose.model<IMedia>("Media", MediaSchema);

export default Media;
