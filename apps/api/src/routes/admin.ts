import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Property } from '../models/Property.js';
import { VisitRequest } from '../models/VisitRequest.js';
import { Neighborhood } from '../models/Neighborhood.js';
import { Landmark } from '../models/Landmark.js';
import { ContactMessage } from '../models/ContactMessage.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { authenticate, allowRoles } from '../middleware/auth.js';

export const adminRouter = Router();
adminRouter.use(authenticate, allowRoles('ADMIN'));

adminRouter.get('/stats', asyncHandler(async (_req, res) => {
  const [users, properties, visits, pendingProperties, contactMessages] = await Promise.all([
    User.countDocuments(), Property.countDocuments(), VisitRequest.countDocuments(), Property.countDocuments({ status: 'PENDING' }), ContactMessage.countDocuments({ status: 'NEW' }),
  ]);
  res.json({ users, properties, visits, pendingProperties, contactMessages });
}));

adminRouter.get('/reports', asyncHandler(async (_req, res) => {
  const [propertiesByStatus, visitsByStatus, usersByRole, contactsByStatus] = await Promise.all([
    Property.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    VisitRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    User.aggregate([{ $group: { _id: { role: '$role', active: '$isActive' }, count: { $sum: 1 } } }, { $sort: { '_id.role': 1, '_id.active': -1 } }]),
    ContactMessage.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
  ]);
  res.json({ propertiesByStatus, visitsByStatus, usersByRole, contactsByStatus });
}));

adminRouter.get('/contacts', asyncHandler(async (_req, res) => {
  const contacts = await ContactMessage.find().sort({ createdAt: -1 }).limit(200);
  res.json({ contacts });
}));

adminRouter.patch('/contacts/:id/status', asyncHandler(async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id || !Types.ObjectId.isValid(id)) throw new HttpError(404, 'Contact message not found');
  const { status } = z.object({ status: z.enum(['NEW', 'REVIEWED', 'RESOLVED']) }).parse(req.body);
  const contact = await ContactMessage.findByIdAndUpdate(id, { status }, { new: true, runValidators: true });
  if (!contact) throw new HttpError(404, 'Contact message not found');
  res.json({ contact });
}));

adminRouter.get('/users', asyncHandler(async (_req, res) => {
  const users = await User.find().select('name email role isActive createdAt').sort({ createdAt: -1 }).limit(200);
  res.json({ users });
}));

adminRouter.patch('/users/:id/status', asyncHandler(async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id || !Types.ObjectId.isValid(id)) throw new HttpError(404, 'User not found');
  if (id === req.auth!.userId.toString()) throw new HttpError(400, 'You cannot deactivate your own account');
  const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
  const user = await User.findByIdAndUpdate(id, { isActive }, { new: true }).select('name email role isActive');
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ user });
}));

adminRouter.get('/properties', asyncHandler(async (_req, res) => {
  const properties = await Property.find({ status: { $in: ['PENDING', 'REJECTED'] } }).populate('landlord', 'name email').populate('neighborhood', 'name').sort({ createdAt: 1 }).limit(100);
  res.json({ properties });
}));

adminRouter.patch('/properties/:id/moderation', asyncHandler(async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id || !Types.ObjectId.isValid(id)) throw new HttpError(404, 'Property not found');
  const input = z.object({ status: z.enum(['AVAILABLE', 'REJECTED']), moderationNote: z.string().trim().max(500).optional() }).parse(req.body);
  const property = await Property.findByIdAndUpdate(id, { status: input.status, moderationNote: input.moderationNote, moderatedBy: req.auth!.userId }, { new: true });
  if (!property) throw new HttpError(404, 'Property not found');
  res.json({ property });
}));

adminRouter.post('/neighborhoods', asyncHandler(async (req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(100), city: z.string().trim().max(100).default('Addis Ababa'), coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).optional() }).parse(req.body);
  const neighborhood = await Neighborhood.create({ name: input.name, city: input.city, ...(input.coordinates ? { center: { type: 'Point', coordinates: input.coordinates } } : {}) });
  res.status(201).json({ neighborhood });
}));

adminRouter.post('/landmarks', asyncHandler(async (req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(120), neighborhood: z.string().refine(Types.ObjectId.isValid), coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]) }).parse(req.body);
  const landmark = await Landmark.create({ name: input.name, neighborhood: input.neighborhood, location: { type: 'Point', coordinates: input.coordinates } });
  res.status(201).json({ landmark });
}));
