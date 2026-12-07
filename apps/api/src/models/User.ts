import { Schema, model, type InferSchemaType } from 'mongoose';

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  phone: { type: String, trim: true, maxlength: 30 },
  role: { type: String, enum: ['TENANT', 'LANDLORD', 'ADMIN'], required: true, default: 'TENANT' },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true, versionKey: false });

export type UserRecord = InferSchemaType<typeof userSchema>;
export const User = model('User', userSchema);
