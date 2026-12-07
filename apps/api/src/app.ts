import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import mongoose from 'mongoose';
import { authRouter } from './routes/auth.js';
import { propertiesRouter } from './routes/properties.js';
import { visitsRouter } from './routes/visits.js';
import { adminRouter } from './routes/admin.js';
import { mediaRouter } from './routes/media.js';
import { contactRouter } from './routes/contact.js';
import { errorHandler, notFound } from './middleware/errors.js';

const app = express();
const origins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((origin) => origin.trim());
app.disable('x-powered-by');
// Render terminates TLS at one reverse proxy; trust only that hop for rate-limit client IPs.
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], baseUri: ["'self'"], fontSrc: ["'self'", 'data:'], formAction: ["'self'"], frameAncestors: ["'self'"], imgSrc: ["'self'", 'data:', 'https:'], objectSrc: ["'none'"], scriptSrc: ["'self'", "'unsafe-inline'"], styleSrc: ["'self'", "'unsafe-inline'"] } } }));
app.use(cors({ origin: origins, credentials: false }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/contact', rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false }));
app.get('/api/health', (_req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  res.status(databaseReady ? 200 : 503).json({ status: databaseReady ? 'ok' : 'degraded', service: 'betoch-api', database: databaseReady ? 'connected' : 'disconnected' });
});
app.use('/api/auth', authRouter);
app.use('/api/properties', propertiesRouter);
app.use('/api/visits', visitsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/media', mediaRouter);
app.use('/api/contact', contactRouter);
type ApiMethod = 'get' | 'post' | 'patch' | 'delete';
type ApiEndpoint = { path: string; method: ApiMethod; summary: string; auth?: boolean; body?: string; success?: number; pathParams?: string[]; query?: Array<{ name: string; type: string; values?: string[] }> };
const endpoints: ApiEndpoint[] = [
  { path: '/api/health', method: 'get', summary: 'Health check' },
  { path: '/api/auth/register', method: 'post', summary: 'Register a tenant or landlord', body: 'RegisterInput', success: 201 },
  { path: '/api/auth/login', method: 'post', summary: 'Sign in', body: 'LoginInput' },
  { path: '/api/auth/me', method: 'get', summary: 'Get current account', auth: true },
  { path: '/api/auth/me', method: 'patch', summary: 'Update current profile', auth: true, body: 'ProfileInput' },
  { path: '/api/properties', method: 'get', summary: 'Search available homes', query: [
    { name: 'page', type: 'integer' }, { name: 'limit', type: 'integer' }, { name: 'neighborhood', type: 'string' },
    { name: 'maxRent', type: 'number' }, { name: 'houseType', type: 'string', values: ['APARTMENT', 'HOUSE', 'STUDIO', 'VILLA', 'OTHER'] },
    { name: 'bedrooms', type: 'integer' }, { name: 'landmark', type: 'string' }, { name: 'maxDistanceKm', type: 'number' },
    { name: 'sort', type: 'string', values: ['newest', 'price_asc', 'price_desc'] },
  ] },
  { path: '/api/properties', method: 'post', summary: 'Create a landlord listing', auth: true, body: 'PropertyInput', success: 201 },
  { path: '/api/properties/neighborhoods', method: 'get', summary: 'List neighborhoods' },
  { path: '/api/properties/landmarks', method: 'get', summary: 'List landmarks' },
  { path: '/api/properties/mine', method: 'get', summary: 'List current landlord properties', auth: true },
  { path: '/api/properties/mine/stats', method: 'get', summary: 'Get landlord property and visit statistics', auth: true },
  { path: '/api/properties/{id}', method: 'get', summary: 'Get an available property', pathParams: ['id'] },
  { path: '/api/properties/{id}', method: 'patch', summary: 'Update a listing', auth: true, body: 'PropertyPatch', pathParams: ['id'] },
  { path: '/api/properties/{id}', method: 'delete', summary: 'Archive a listing', auth: true, pathParams: ['id'] },
  { path: '/api/properties/{id}/images', method: 'post', summary: 'Upload listing images to MongoDB GridFS', auth: true, body: 'ImageUpload', success: 201, pathParams: ['id'] },
  { path: '/api/properties/{id}/images/{imageId}', method: 'delete', summary: 'Remove a listing image from GridFS', auth: true, pathParams: ['id', 'imageId'] },
  { path: '/api/visits', method: 'get', summary: 'List visits', auth: true },
  { path: '/api/visits', method: 'post', summary: 'Request a home visit', auth: true, body: 'VisitInput', success: 201 },
  { path: '/api/visits/{id}/status', method: 'patch', summary: 'Update a visit status', auth: true, body: 'VisitStatusInput', pathParams: ['id'] },
  { path: '/api/contact', method: 'post', summary: 'Send a contact message', body: 'ContactMessage', success: 201 },
  { path: '/api/admin/stats', method: 'get', summary: 'Get platform statistics', auth: true },
  { path: '/api/admin/reports', method: 'get', summary: 'Get platform activity reports', auth: true },
  { path: '/api/admin/contacts', method: 'get', summary: 'List contact messages', auth: true },
  { path: '/api/admin/contacts/{id}/status', method: 'patch', summary: 'Update contact status', auth: true, body: 'ContactStatusInput', pathParams: ['id'] },
  { path: '/api/admin/users', method: 'get', summary: 'List accounts', auth: true },
  { path: '/api/admin/users/{id}/status', method: 'patch', summary: 'Change account activation', auth: true, body: 'AccountStatusInput', pathParams: ['id'] },
  { path: '/api/admin/properties', method: 'get', summary: 'List listings for moderation', auth: true },
  { path: '/api/admin/properties/{id}/moderation', method: 'patch', summary: 'Moderate a listing', auth: true, body: 'ModerationInput', pathParams: ['id'] },
  { path: '/api/admin/neighborhoods', method: 'post', summary: 'Create a neighborhood', auth: true, body: 'NeighborhoodInput', success: 201 },
  { path: '/api/admin/landmarks', method: 'post', summary: 'Create a landmark', auth: true, body: 'LandmarkInput', success: 201 },
  { path: '/api/media/{id}', method: 'get', summary: 'Stream a GridFS image', pathParams: ['id'] },
];
const paths: Record<string, Record<string, unknown>> = {};
for (const endpoint of endpoints) {
  const operation: Record<string, unknown> = {
    summary: endpoint.summary,
    responses: {
      [String(endpoint.success ?? 200)]: { description: endpoint.success === 201 ? 'Resource created' : 'Request completed' },
      ...(endpoint.path === '/api/health' ? { '503': { description: 'MongoDB connection is not ready' } } : {}),
      '400': { description: 'Invalid input' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient role or ownership' },
      '404': { description: 'Resource not found' }, '409': { description: 'Request conflicts with current resource state' },
    },
  };
  if (endpoint.auth) operation.security = [{ bearerAuth: [] }];
  if (endpoint.pathParams?.length) operation.parameters = endpoint.pathParams.map((name) => ({ name, in: 'path', required: true, schema: { type: 'string' } }));
  if (endpoint.query?.length) operation.parameters = endpoint.query.map((parameter) => ({ name: parameter.name, in: 'query', required: false, schema: { type: parameter.type, ...(parameter.values ? { enum: parameter.values } : {}) } }));
  if (endpoint.body) {
    const contentType = endpoint.body === 'ImageUpload' ? 'multipart/form-data' : 'application/json';
    operation.requestBody = { required: true, content: { [contentType]: { schema: { $ref: `#/components/schemas/${endpoint.body}` } } } };
  }
  const pathOperations = paths[endpoint.path] ?? (paths[endpoint.path] = {});
  pathOperations[endpoint.method] = operation;
}
const openApiDocument = {
  openapi: '3.0.3',
  info: { title: 'Betoch API', version: '0.2.0', description: 'Property search, landlord and tenant workflows, contact messages, and administration.' },
  servers: [{ url: '/' }],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'string' } }, required: ['error'] },
      RegisterInput: { type: 'object', properties: { name: { type: 'string', minLength: 2, maxLength: 100 }, email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8, maxLength: 128 }, phone: { type: 'string', maxLength: 30 }, role: { type: 'string', enum: ['TENANT', 'LANDLORD'] } }, required: ['name', 'email', 'password'] },
      LoginInput: { type: 'object', properties: { email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8, maxLength: 128 } }, required: ['email', 'password'] },
      ProfileInput: { type: 'object', properties: { name: { type: 'string', minLength: 2, maxLength: 100 }, phone: { type: 'string', maxLength: 30 } }, required: ['name'] },
      PropertyInput: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, rent: { type: 'number', minimum: 1 }, houseType: { type: 'string', enum: ['APARTMENT', 'HOUSE', 'STUDIO', 'VILLA', 'OTHER'] }, bedrooms: { type: 'integer', minimum: 0 }, bathrooms: { type: 'integer', minimum: 1 }, neighborhood: { type: 'string' }, coordinates: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 } }, required: ['title', 'description', 'rent', 'houseType', 'bedrooms', 'bathrooms', 'neighborhood', 'coordinates'] },
      PropertyPatch: { type: 'object', description: 'Partial property fields; status may be AVAILABLE or RENTED.' },
      VisitInput: { type: 'object', properties: { propertyId: { type: 'string' }, preferredAt: { type: 'string', format: 'date-time' }, message: { type: 'string', maxLength: 1000 } }, required: ['propertyId', 'preferredAt'] },
      VisitStatusInput: { type: 'object', properties: { status: { type: 'string', enum: ['APPROVED', 'REJECTED', 'CANCELLED'] }, responseNote: { type: 'string', maxLength: 500 } }, required: ['status'] },
      ContactMessage: { type: 'object', properties: { name: { type: 'string', minLength: 2, maxLength: 100 }, email: { type: 'string', format: 'email' }, subject: { type: 'string', minLength: 4, maxLength: 160 }, message: { type: 'string', minLength: 20, maxLength: 3000 } }, required: ['name', 'email', 'subject', 'message'] },
      ContactStatusInput: { type: 'object', properties: { status: { type: 'string', enum: ['NEW', 'REVIEWED', 'RESOLVED'] } }, required: ['status'] },
      AccountStatusInput: { type: 'object', properties: { isActive: { type: 'boolean' } }, required: ['isActive'] },
      ModerationInput: { type: 'object', properties: { status: { type: 'string', enum: ['AVAILABLE', 'REJECTED'] }, moderationNote: { type: 'string', maxLength: 500 } }, required: ['status'] },
      NeighborhoodInput: { type: 'object', properties: { name: { type: 'string' }, city: { type: 'string' }, coordinates: { type: 'array', items: { type: 'number' } } }, required: ['name'] },
      LandmarkInput: { type: 'object', properties: { name: { type: 'string' }, neighborhood: { type: 'string' }, coordinates: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 } }, required: ['name', 'neighborhood', 'coordinates'] },
      ImageUpload: { type: 'object', properties: { images: { type: 'array', items: { type: 'string', format: 'binary' }, maxItems: 8 } }, required: ['images'] },
    },
  },
  paths,
};
app.get('/api/openapi.json', (_req, res) => res.json(openApiDocument));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));
app.use(notFound);
app.use(errorHandler);

export default app;
