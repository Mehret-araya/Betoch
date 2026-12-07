import { Schema, model } from 'mongoose';

const visitRequestSchema = new Schema({
  property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
  tenant: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  landlord: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  preferredAt: { type: Date, required: true },
  visitDay: { type: String, required: true },
  message: { type: String, trim: true, maxlength: 1000 },
  status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'], default: 'PENDING', index: true },
  responseNote: { type: String, maxlength: 500 },
}, { timestamps: true, versionKey: false });
visitRequestSchema.index({ property: 1, tenant: 1, status: 1 });
visitRequestSchema.index({ property: 1, preferredAt: 1, status: 1 });
visitRequestSchema.index({ property: 1, tenant: 1 }, { unique: true, partialFilterExpression: { status: 'PENDING' } });
visitRequestSchema.index({ property: 1, visitDay: 1 }, { unique: true, partialFilterExpression: { status: 'APPROVED' } });
export const VisitRequest = model('VisitRequest', visitRequestSchema);
