import { Schema, model } from 'mongoose';

const contactMessageSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  subject: { type: String, required: true, trim: true, minlength: 4, maxlength: 160 },
  message: { type: String, required: true, trim: true, minlength: 20, maxlength: 3000 },
  status: { type: String, enum: ['NEW', 'REVIEWED', 'RESOLVED'], default: 'NEW', index: true },
}, { timestamps: true, versionKey: false });

contactMessageSchema.index({ status: 1, createdAt: -1 });
export const ContactMessage = model('ContactMessage', contactMessageSchema);
