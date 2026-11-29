import mongoose, { Schema } from "mongoose";
const CareerJobSchema = new Schema({ title: { type: String, required: true, trim: true, maxlength: 160 }, location: { type: String, required: true, trim: true, maxlength: 120 }, department: { type: String, trim: true, maxlength: 120 }, description: { type: String, required: true, maxlength: 8000 }, active: { type: Boolean, default: true } }, { timestamps: true });
export default mongoose.models.CareerJob || mongoose.model("CareerJob", CareerJobSchema);
