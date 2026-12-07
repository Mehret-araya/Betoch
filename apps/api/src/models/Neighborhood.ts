import { Schema, model } from 'mongoose';

const neighborhoodSchema = new Schema({
  name: { type: String, required: true, trim: true, unique: true, maxlength: 100 },
  city: { type: String, default: 'Addis Ababa', trim: true },
  center: { type: { type: String, enum: ['Point'], default: 'Point' }, coordinates: { type: [Number], default: undefined } },
}, { timestamps: true, versionKey: false });
neighborhoodSchema.index({ center: '2dsphere' });
export const Neighborhood = model('Neighborhood', neighborhoodSchema);
