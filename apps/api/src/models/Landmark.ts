import { Schema, model } from 'mongoose';

const landmarkSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  neighborhood: { type: Schema.Types.ObjectId, ref: 'Neighborhood', required: true, index: true },
  location: { type: { type: String, enum: ['Point'], default: 'Point' }, coordinates: { type: [Number], required: true } },
}, { timestamps: true, versionKey: false });
landmarkSchema.index({ location: '2dsphere' });
landmarkSchema.index({ neighborhood: 1, name: 1 }, { unique: true });
export const Landmark = model('Landmark', landmarkSchema);
