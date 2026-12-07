import { Router } from 'express';
import { Types } from 'mongoose';
import multer from 'multer';
import { z } from 'zod';
import { Property } from '../models/Property.js';
import { Neighborhood } from '../models/Neighborhood.js';
import { Landmark } from '../models/Landmark.js';
import { VisitRequest } from '../models/VisitRequest.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { priceAssessment } from '../utils/pricing.js';
import { haversineKm } from '../utils/geo.js';
import { storePropertyImage, removePropertyImage } from '../services/imageStorage.js';
import { buildLandlordStats, landlordAggregateMatch } from '../utils/landlordStats.js';

export const propertiesRouter = Router();
const propertyInput = z.object({
  title: z.string().trim().min(8).max(140), description: z.string().trim().min(20).max(4000), rent: z.number().positive().max(100_000_000),
  houseType: z.enum(['APARTMENT', 'HOUSE', 'STUDIO', 'VILLA', 'OTHER']), bedrooms: z.number().int().min(0).max(30), bathrooms: z.number().int().min(1).max(30),
  neighborhood: z.string().refine(Types.ObjectId.isValid, 'Invalid neighborhood'), coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  images: z.array(z.string().max(2048).refine((value) => {
    if (/^\/api\/media\/[a-f\d]{24}$/i.test(value)) return true;
    try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
  }, 'Image must be an HTTP(S) URL or a Betoch image')).max(12).default([]),
  landmarks: z.array(z.object({ landmark: z.string().refine(Types.ObjectId.isValid), distanceKm: z.number().min(0) })).max(20).default([]),
});
const searchInput = z.object({
  neighborhood: z.string().trim().max(100).optional(), maxRent: z.coerce.number().positive().optional(),
  houseType: z.enum(['APARTMENT', 'HOUSE', 'STUDIO', 'VILLA', 'OTHER']).optional(), bedrooms: z.coerce.number().int().min(0).max(30).optional(),
  landmark: z.string().refine((value) => Types.ObjectId.isValid(value)).optional(), maxDistanceKm: z.coerce.number().positive().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(12), sort: z.enum(['newest', 'price_asc', 'price_desc']).default('newest'),
}).partial();
const acceptedImageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 8, fields: 0 },
  fileFilter: (_req, file, callback) => {
    if (!acceptedImageTypes.includes(file.mimetype)) return callback(new HttpError(400, 'Upload a JPG, PNG, or WebP image'));
    callback(null, true);
  },
});

propertiesRouter.get('/neighborhoods', asyncHandler(async (_req, res) => {
  const neighborhoods = await Neighborhood.find().select('name city').sort({ name: 1 });
  res.json({ neighborhoods });
}));

propertiesRouter.get('/landmarks', asyncHandler(async (_req, res) => {
  const landmarks = await Landmark.find().populate('neighborhood', 'name').select('name neighborhood location').sort({ name: 1 });
  res.json({ landmarks });
}));

propertiesRouter.get('/', asyncHandler(async (req, res) => {
  const query = searchInput.parse(req.query);
  const filter: Record<string, unknown> = { status: 'AVAILABLE' };
  if (query.neighborhood) {
    if (Types.ObjectId.isValid(query.neighborhood)) filter.neighborhood = query.neighborhood;
    else {
      const neighborhood = await Neighborhood.findOne({ name: new RegExp(`^${query.neighborhood.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
      filter.neighborhood = neighborhood?._id ?? null;
    }
  }
  if (query.maxRent) filter.rent = { $lte: query.maxRent };
  if (query.houseType) filter.houseType = query.houseType;
  if (query.bedrooms !== undefined) filter.bedrooms = query.bedrooms >= 5 ? { $gte: 5 } : query.bedrooms;
  const landmarkId = query.landmark;
  if (landmarkId && !query.maxDistanceKm) throw new HttpError(400, 'A maximum distance is required when filtering by landmark');
  const maxDistanceKm = query.maxDistanceKm ?? Number.POSITIVE_INFINITY;
  let landmarkCoordinates: [number, number] | undefined;
  if (landmarkId && Number.isFinite(maxDistanceKm) && maxDistanceKm > 0) {
    const landmark = await Landmark.findById(landmarkId).select('location');
    if (landmark?.location?.coordinates?.length === 2) landmarkCoordinates = landmark.location.coordinates as [number, number];
    else filter._id = null;
    if (landmarkCoordinates) filter.location = { $geoWithin: { $centerSphere: [landmarkCoordinates, maxDistanceKm / 6371] } };
  }
  const limit = query.limit ?? 12;
  const page = query.page ?? 1;
  const skip = (page - 1) * limit;
  const sort: Record<string, 1 | -1> = query.sort === 'price_asc' ? { rent: 1 } : query.sort === 'price_desc' ? { rent: -1 } : { createdAt: -1 };
  const candidateQuery = Property.find(filter).populate('neighborhood', 'name city').sort(sort);
  const [properties, total] = await Promise.all([candidateQuery.skip(skip).limit(limit).lean(), Property.countDocuments(filter)]);
  const distances = new Map<string, number>();
  if (landmarkCoordinates) {
    for (const property of properties) {
      const coordinates = property.location?.coordinates as [number, number];
      distances.set(property._id.toString(), Number(haversineKm(coordinates, landmarkCoordinates).toFixed(2)));
    }
  }
  const groups = properties.map((property) => {
    const neighborhoodId = property.neighborhood && typeof property.neighborhood === 'object' && '_id' in property.neighborhood ? property.neighborhood._id : property.neighborhood;
    return { property, neighborhoodId, key: `${String(neighborhoodId)}:${property.houseType}` };
  });
  const comparables = groups.length ? await Property.find({ status: 'AVAILABLE', $or: groups.map(({ neighborhoodId, property }) => ({ neighborhood: neighborhoodId, houseType: property.houseType })) }).select('rent neighborhood houseType').lean() : [];
  const rentGroups = new Map<string, Array<{ id: string; rent: number }>>();
  for (const comparable of comparables) {
    const key = `${String(comparable.neighborhood)}:${comparable.houseType}`;
    rentGroups.set(key, [...(rentGroups.get(key) ?? []), { id: comparable._id.toString(), rent: comparable.rent }]);
  }
  const assessments = groups.map(({ property, key }) => [property._id.toString(), priceAssessment(property.rent, (rentGroups.get(key) ?? []).filter((item) => item.id !== property._id.toString()).map((item) => item.rent))] as const);
  res.json({ properties, priceAssessments: Object.fromEntries(assessments), distancesKm: Object.fromEntries(distances), pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}));

propertiesRouter.get('/mine', authenticate, allowRoles('LANDLORD', 'ADMIN'), asyncHandler(async (req, res) => {
  const filter = req.auth!.role === 'ADMIN' ? {} : { landlord: req.auth!.userId };
  const properties = await Property.find(filter).populate('neighborhood', 'name city').sort({ createdAt: -1 });
  res.json({ properties });
}));

propertiesRouter.get('/mine/stats', authenticate, allowRoles('LANDLORD', 'ADMIN'), asyncHandler(async (req, res) => {
  const landlordFilter = landlordAggregateMatch(req.auth!.role, req.auth!.userId);
  const visitFilter = landlordAggregateMatch(req.auth!.role, req.auth!.userId);
  const [propertyGroups, visitGroups, perProperty] = await Promise.all([
    Property.aggregate([{ $match: landlordFilter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    VisitRequest.aggregate([{ $match: visitFilter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    VisitRequest.aggregate([{ $match: visitFilter }, { $group: { _id: { property: '$property', status: '$status' }, count: { $sum: 1 } } }]),
  ]);
  res.json(buildLandlordStats(propertyGroups, visitGroups, perProperty));
}));

propertiesRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id || !Types.ObjectId.isValid(id)) throw new HttpError(404, 'Property not found');
  const property = await Property.findOne({ _id: id, status: 'AVAILABLE' }).populate('neighborhood', 'name city').populate('landmarks.landmark', 'name location');
  if (!property) throw new HttpError(404, 'Property not found');
  const populatedNeighborhood = property.neighborhood as unknown as { _id?: Types.ObjectId };
  const neighborhoodId = populatedNeighborhood && populatedNeighborhood._id ? populatedNeighborhood._id : property.neighborhood;
  const comparables = await Property.find({ _id: { $ne: property._id }, status: 'AVAILABLE', neighborhood: neighborhoodId, houseType: property.houseType }).select('rent').lean();
  res.json({ property, priceAssessment: priceAssessment(property.rent, comparables.map((item) => item.rent)) });
}));

propertiesRouter.post('/', authenticate, allowRoles('LANDLORD'), asyncHandler(async (req, res) => {
  const input = propertyInput.parse(req.body);
  if (!await Neighborhood.exists({ _id: input.neighborhood })) throw new HttpError(400, 'Choose an existing neighborhood');
  const landmarkIds = input.landmarks.map((item) => new Types.ObjectId(item.landmark));
  if (landmarkIds.length) {
    const found = await Landmark.find({ _id: { $in: landmarkIds }, neighborhood: input.neighborhood }).countDocuments();
    if (found !== landmarkIds.length) throw new HttpError(400, 'Choose landmarks from this neighborhood');
  }
  const property = await Property.create({ ...input, landlord: req.auth!.userId, location: { type: 'Point', coordinates: input.coordinates } });
  res.status(201).json({ property });
}));

propertiesRouter.post('/:id/images', authenticate, allowRoles('LANDLORD'), imageUpload.array('images', 8), asyncHandler(async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id || !Types.ObjectId.isValid(id)) throw new HttpError(404, 'Property not found');
  const property = await Property.findById(id);
  if (!property) throw new HttpError(404, 'Property not found');
  if (!property.landlord.equals(req.auth!.userId)) throw new HttpError(403, 'You can only upload images to your own listing');
  const files = (req.files || []) as Express.Multer.File[];
  if (!files.length) throw new HttpError(400, 'Choose at least one JPG, PNG, or WebP image');
  if (property.images.length + files.length > 12) throw new HttpError(400, 'A listing can have at most 12 images');
  const signatureIsValid = (file: Express.Multer.File) => {
    if (file.mimetype === 'image/jpeg') return file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
    if (file.mimetype === 'image/png') return file.buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (file.mimetype === 'image/webp') return file.buffer.toString('ascii', 0, 4) === 'RIFF' && file.buffer.toString('ascii', 8, 12) === 'WEBP';
    return false;
  };
  if (files.some((file) => !signatureIsValid(file))) throw new HttpError(400, 'One or more files do not match their image type');
  const uploaded: string[] = [];
  try {
    for (const file of files) uploaded.push(await storePropertyImage(file, req.auth!.userId.toString()));
    property.images.push(...uploaded);
    await property.save();
  } catch (error) {
    await Promise.allSettled(uploaded.map(removePropertyImage));
    throw error;
  }
  res.status(201).json({ images: property.images });
}));

propertiesRouter.delete('/:id/images/:imageId', authenticate, allowRoles('LANDLORD'), asyncHandler(async (req, res) => {
  const propertyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const imageId = Array.isArray(req.params.imageId) ? req.params.imageId[0] : req.params.imageId;
  if (!propertyId || !imageId || !Types.ObjectId.isValid(propertyId) || !Types.ObjectId.isValid(imageId)) throw new HttpError(404, 'Image not found');
  const property = await Property.findById(propertyId);
  if (!property) throw new HttpError(404, 'Property not found');
  if (!property.landlord.equals(req.auth!.userId)) throw new HttpError(403, 'You can only manage images on your own listing');
  const imageUrl = `/api/media/${imageId}`;
  if (!property.images.includes(imageUrl)) throw new HttpError(404, 'Image not found on this listing');
  property.images = property.images.filter((image) => image !== imageUrl);
  await property.save();
  await removePropertyImage(imageUrl);
  res.json({ images: property.images });
}));

propertiesRouter.patch('/:id', authenticate, allowRoles('LANDLORD', 'ADMIN'), asyncHandler(async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id || !Types.ObjectId.isValid(id)) throw new HttpError(404, 'Property not found');
  const property = await Property.findById(id);
  if (!property) throw new HttpError(404, 'Property not found');
  if (req.auth!.role !== 'ADMIN' && !property.landlord.equals(req.auth!.userId)) throw new HttpError(403, 'You can only edit your own listings');
  const patch = propertyInput.partial().extend({ status: z.enum(['AVAILABLE', 'RENTED']) }).partial().parse(req.body);
  if (patch.neighborhood && !await Neighborhood.exists({ _id: patch.neighborhood })) throw new HttpError(400, 'Choose an existing neighborhood');
  if (patch.landmarks?.length) {
    const found = await Landmark.find({ _id: { $in: patch.landmarks.map((item) => item.landmark) }, neighborhood: patch.neighborhood || property.neighborhood }).countDocuments();
    if (found !== patch.landmarks.length) throw new HttpError(400, 'Choose landmarks from the listing neighborhood');
  }
  if (patch.status === 'AVAILABLE' && req.auth!.role !== 'ADMIN' && !['AVAILABLE', 'RENTED'].includes(property.status)) throw new HttpError(409, 'A listing must be approved before it can be made available');
  const { coordinates, ...fields } = patch;
  Object.assign(property, fields);
  if (coordinates) property.location = { type: 'Point', coordinates };
  await property.save();
  if (patch.status === 'RENTED') {
    await VisitRequest.updateMany(
      { property: property._id, status: 'PENDING' },
      { $set: { status: 'REJECTED', responseNote: 'The property is no longer available.' } },
    );
  }
  res.json({ property });
}));

propertiesRouter.delete('/:id', authenticate, allowRoles('LANDLORD', 'ADMIN'), asyncHandler(async (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id || !Types.ObjectId.isValid(id)) throw new HttpError(404, 'Property not found');
  const property = await Property.findById(id);
  if (!property) throw new HttpError(404, 'Property not found');
  if (req.auth!.role !== 'ADMIN' && !property.landlord.equals(req.auth!.userId)) throw new HttpError(403, 'You can only remove your own listings');
  const activeVisit = await VisitRequest.exists({ property: property._id, status: { $in: ['PENDING', 'APPROVED'] } });
  if (activeVisit) throw new HttpError(409, 'Resolve active visit requests before removing this listing');
  property.status = 'ARCHIVED';
  await property.save();
  res.json({ property });
}));
