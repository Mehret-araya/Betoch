import { Types } from 'mongoose';
import jwt from 'jsonwebtoken';
import type { RequestHandler } from 'express';
import { User } from '../models/User.js';
import { asyncHandler, HttpError } from './errors.js';

type TokenClaims = { sub: string; role: 'TENANT' | 'LANDLORD' | 'ADMIN' };

export const authenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) throw new HttpError(401, 'Sign in to continue');
  let claims: TokenClaims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET!, { algorithms: ['HS256'] }) as TokenClaims;
    if (!Types.ObjectId.isValid(claims.sub)) throw new Error('Invalid subject');
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(401, 'Your session is invalid or expired');
  }
  const user = await User.findById(claims.sub).select('_id role isActive');
  if (!user || !user.isActive) throw new HttpError(401, 'Account is unavailable');
  req.auth = { userId: user._id, role: user.role };
  next();
});

export function allowRoles(...roles: Array<'TENANT' | 'LANDLORD' | 'ADMIN'>): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) return next(new HttpError(403, 'You do not have permission to do that'));
    next();
  };
}
