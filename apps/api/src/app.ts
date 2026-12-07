import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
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
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], baseUri: ["'self'"], fontSrc: ["'self'", 'data:'], formAction: ["'self'"], frameAncestors: ["'self'"], imgSrc: ["'self'", 'data:', 'https:'], objectSrc: ["'none'"], scriptSrc: ["'self'", "'unsafe-inline'"], styleSrc: ["'self'", "'unsafe-inline'"] } } }));
app.use(cors({ origin: origins, credentials: false }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/contact', rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'betoch-api' }));
app.use('/api/auth', authRouter);
app.use('/api/properties', propertiesRouter);
app.use('/api/visits', visitsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/media', mediaRouter);
app.use('/api/contact', contactRouter);
const endpoints = [
  ['/api/health', 'get', 'Health check'], ['/api/auth/register', 'post', 'Register a tenant or landlord'],
  ['/api/auth/login', 'post', 'Sign in'], ['/api/auth/me', 'get', 'Get current account'],
  ['/api/auth/me', 'patch', 'Update current profile'], ['/api/properties', 'get', 'Search available homes'],
  ['/api/properties', 'post', 'Create a landlord listing'], ['/api/properties/neighborhoods', 'get', 'List neighborhoods'],
  ['/api/properties/landmarks', 'get', 'List landmarks'], ['/api/properties/mine', 'get', 'List current landlord properties'],
  ['/api/properties/mine/stats', 'get', 'Get landlord property and visit statistics'], ['/api/properties/{id}', 'get', 'Get an available property'],
  ['/api/properties/{id}', 'patch', 'Update a listing'], ['/api/properties/{id}', 'delete', 'Archive a listing'],
  ['/api/properties/{id}/images', 'post', 'Upload listing images to MongoDB GridFS'], ['/api/visits', 'get', 'List visits'],
  ['/api/visits', 'post', 'Request a home visit'], ['/api/visits/{id}/status', 'patch', 'Update a visit status'],
  ['/api/contact', 'post', 'Send a contact message'], ['/api/admin/stats', 'get', 'Get platform statistics'],
  ['/api/admin/contacts', 'get', 'List contact messages'], ['/api/admin/contacts/{id}/status', 'patch', 'Update contact status'],
  ['/api/admin/users', 'get', 'List accounts'], ['/api/admin/users/{id}/status', 'patch', 'Change account activation'],
  ['/api/admin/properties', 'get', 'List listings for moderation'], ['/api/admin/properties/{id}/moderation', 'patch', 'Moderate a listing'],
  ['/api/admin/neighborhoods', 'post', 'Create a neighborhood'], ['/api/admin/landmarks', 'post', 'Create a landmark'],
  ['/api/media/{id}', 'get', 'Stream a GridFS image'],
] as const;
const openApiDocument = {
  openapi: '3.0.3',
  info: { title: 'Betoch API', version: '0.2.0', description: 'Property search, landlord and tenant workflows, contact messages, and administration.' },
  servers: [{ url: '/' }],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'string' } }, required: ['error'] },
      ContactMessage: { type: 'object', properties: { name: { type: 'string', minLength: 2, maxLength: 100 }, email: { type: 'string', format: 'email' }, subject: { type: 'string', minLength: 4, maxLength: 160 }, message: { type: 'string', minLength: 20, maxLength: 3000 } }, required: ['name', 'email', 'subject', 'message'] },
    },
  },
  paths: Object.fromEntries(endpoints.map(([path, method, summary]) => [path, { [method]: { summary, ...(path.includes('/auth/') || path.includes('/mine') || path.includes('/visits') || path.includes('/admin/') || path.includes('/images') ? { security: [{ bearerAuth: [] }] } : {}), responses: { '200': { description: 'Request completed' }, '400': { description: 'Invalid input' }, '401': { description: 'Authentication required' } } } }])),
};
app.get('/api/openapi.json', (_req, res) => res.json(openApiDocument));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));
app.use(notFound);
app.use(errorHandler);

export default app;
