import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { authenticate } from '../middleware/auth.js';

export const authRouter = Router();
const credentials = z.object({ email: z.string().email().max(254), password: z.string().min(8).max(128) });
const signup = credentials.extend({ name: z.string().trim().min(2).max(100), phone: z.string().trim().max(30).optional(), role: z.enum(['TENANT', 'LANDLORD']).default('TENANT') });

function session(user: { _id: { toString(): string }; name: string; email: string; role: 'TENANT' | 'LANDLORD' | 'ADMIN' }) {
  const token = jwt.sign({ role: user.role }, process.env.JWT_SECRET!, { algorithm: 'HS256', subject: user._id.toString(), expiresIn: (process.env.JWT_EXPIRES_IN || '1d') as SignOptions['expiresIn'] });
  return { token, user: { id: user._id, name: user.name, email: user.email, role: user.role } };
}

authRouter.post('/register', asyncHandler(async (req, res) => {
  const input = signup.parse(req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await User.create({ name: input.name, email: input.email, phone: input.phone, role: input.role, passwordHash });
  res.status(201).json(session(user));
}));

authRouter.post('/login', asyncHandler(async (req, res) => {
  const input = credentials.parse(req.body);
  const user = await User.findOne({ email: input.email.toLowerCase() }).select('+passwordHash');
  if (!user || !await bcrypt.compare(input.password, user.passwordHash)) throw new HttpError(401, 'Email or password is incorrect');
  if (!user.isActive) throw new HttpError(403, 'This account is inactive');
  res.json(session(user));
}));

authRouter.get('/me', authenticate, asyncHandler(async (req, res) => {
  const user = await User.findById(req.auth!.userId).select('name email phone role isActive createdAt');
  if (!user) throw new HttpError(404, 'Account not found');
  res.json({ user });
}));

authRouter.patch('/me', authenticate, asyncHandler(async (req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(100), phone: z.string().trim().max(30).optional() }).parse(req.body);
  const user = await User.findByIdAndUpdate(req.auth!.userId, input, { new: true, runValidators: true }).select('name email phone role isActive createdAt');
  if (!user) throw new HttpError(404, 'Account not found');
  res.json({ user });
}));
