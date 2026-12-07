import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { imageBucket } from '../services/imageStorage.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';

export const mediaRouter = Router();

mediaRouter.get('/:id', asyncHandler(async (req, res, next) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id || !ObjectId.isValid(id)) throw new HttpError(404, 'Image not found');
  const bucket = imageBucket();
  const file = await bucket.find({ _id: new ObjectId(id) }).next();
  if (!file) throw new HttpError(404, 'Image not found');
  const contentType = file.contentType || file.metadata?.contentType;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(String(contentType))) throw new HttpError(404, 'Image not found');
  res.set({ 'Content-Type': String(contentType), 'Content-Length': String(file.length), 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  const stream = bucket.openDownloadStream(new ObjectId(id));
  stream.on('error', next);
  stream.pipe(res);
}));
