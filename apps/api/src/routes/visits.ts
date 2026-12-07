import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { Property } from '../models/Property.js';
import { VisitRequest } from '../models/VisitRequest.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { addisCalendarDay, visitTransitionError } from '../utils/visitRules.js';

export const visitsRouter = Router();
const requestInput = z.object({ preferredAt: z.string().datetime().refine((value) => new Date(value) > new Date(), 'Visit time must be in the future'), message: z.string().trim().max(1000).optional() });

visitsRouter.use(authenticate);
visitsRouter.post('/', allowRoles('TENANT'), asyncHandler(async (req, res) => {
  const { propertyId } = z.object({ propertyId: z.string().refine(Types.ObjectId.isValid) }).parse(req.body);
  const input = requestInput.parse(req.body);
  const property = await Property.findOne({ _id: propertyId, status: 'AVAILABLE' });
  if (!property) throw new HttpError(404, 'This home is no longer available');
  const preferredAt = new Date(input.preferredAt);
  const visit = await VisitRequest.create({ property: property._id, tenant: req.auth!.userId, landlord: property.landlord, preferredAt, visitDay: addisCalendarDay(preferredAt), message: input.message });
  // Close the race where a landlord marks the listing rented after the initial read.
  const stillAvailable = await Property.exists({ _id: property._id, status: 'AVAILABLE' });
  if (!stillAvailable) {
    await VisitRequest.updateOne(
      { _id: visit._id, status: 'PENDING' },
      { $set: { status: 'REJECTED', responseNote: 'The property is no longer available.' } },
    );
    throw new HttpError(409, 'This home is no longer available for visits');
  }
  res.status(201).json({ visit });
}));

visitsRouter.get('/', allowRoles('TENANT', 'LANDLORD', 'ADMIN'), asyncHandler(async (req, res) => {
  const filter = req.auth!.role === 'ADMIN' ? {} : req.auth!.role === 'TENANT' ? { tenant: req.auth!.userId } : { landlord: req.auth!.userId };
  const visits = await VisitRequest.find(filter).populate('property', 'title rent neighborhood').populate('tenant', 'name email phone').populate('landlord', 'name email phone').sort({ preferredAt: 1 });
  res.json({ visits });
}));

visitsRouter.patch('/:id/status', allowRoles('LANDLORD', 'ADMIN', 'TENANT'), asyncHandler(async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id || !Types.ObjectId.isValid(id)) throw new HttpError(404, 'Visit request not found');
  const input = z.object({ status: z.enum(['APPROVED', 'REJECTED', 'CANCELLED']), responseNote: z.string().trim().max(500).optional() }).parse(req.body);
  const visit = await VisitRequest.findById(id);
  if (!visit) throw new HttpError(404, 'Visit request not found');
  const ruleError = visitTransitionError(visit.status, input.status, req.auth!.role, req.auth!.userId.toString(), visit.tenant.toString(), visit.landlord.toString());
  if (ruleError) throw new HttpError(ruleError === 'This request has already been resolved' ? 409 : 403, ruleError);
  try {
    const updated = await VisitRequest.findOneAndUpdate({ _id: id, status: 'PENDING' }, { status: input.status, responseNote: input.responseNote }, { new: true, runValidators: true });
    if (!updated) throw new HttpError(409, 'This request has already been resolved');
    res.json({ visit: updated });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) throw new HttpError(409, 'Another visit has already been approved for that property and day');
    throw error;
  }
}));
