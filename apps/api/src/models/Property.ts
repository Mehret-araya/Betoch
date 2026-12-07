import { Schema, model } from 'mongoose';

const propertySchema = new Schema({
  landlord: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 8, maxlength: 140 },
  description: { type: String, required: true, trim: true, minlength: 20, maxlength: 4000 },
  rent: { type: Number, required: true, min: 1, max: 100_000_000 },
  houseType: { type: String, enum: ['APARTMENT', 'HOUSE', 'STUDIO', 'VILLA', 'OTHER'], required: true },
  bedrooms: { type: Number, required: true, min: 0, max: 30 },
  bathrooms: { type: Number, required: true, min: 1, max: 30 },
  neighborhood: { type: Schema.Types.ObjectId, ref: 'Neighborhood', required: true, index: true },
  location: { type: { type: String, enum: ['Point'], default: 'Point' }, coordinates: { type: [Number], required: true } },
  landmarks: [{ landmark: { type: Schema.Types.ObjectId, ref: 'Landmark' }, distanceKm: { type: Number, required: true, min: 0 } }],
  images: [{ type: String, trim: true, maxlength: 2048 }],
  status: { type: String, enum: ['PENDING', 'AVAILABLE', 'RENTED', 'REJECTED', 'ARCHIVED'], default: 'PENDING', index: true },
  moderationNote: { type: String, maxlength: 500 },
  moderatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true, versionKey: false });
propertySchema.index({ location: '2dsphere' });
propertySchema.index({ status: 1, neighborhood: 1, houseType: 1, rent: 1 });
propertySchema.index({ status: 1, createdAt: -1 });
export const Property = model('Property', propertySchema);
