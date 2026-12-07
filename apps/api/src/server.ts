import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { connectDatabase } from './config/database.js';
import { User } from './models/User.js';
import { Property } from './models/Property.js';
import { Neighborhood } from './models/Neighborhood.js';
import { Landmark } from './models/Landmark.js';
import { VisitRequest } from './models/VisitRequest.js';
import { ContactMessage } from './models/ContactMessage.js';

// Resolve the API's own .env file from this module location, not process.cwd().
// This works both from src/server.ts (tsx) and dist/server.js (production build).
const apiEnvPath = fileURLToPath(new URL('../.env', import.meta.url));
dotenv.config({ path: apiEnvPath });
const { default: app } = await import('./app.js');

const port = Number(process.env.PORT) || 4000;
const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) throw new Error(`MONGODB_URI is required. Set it in ${apiEnvPath} or the API process environment.`);
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');

try {
  await connectDatabase(mongoUri);
  await Promise.all([User.init(), Property.init(), Neighborhood.init(), Landmark.init(), VisitRequest.init(), ContactMessage.init()]);
} catch (error) {
  const errorName = error instanceof Error ? error.name : 'UnknownError';
  console.error(`MongoDB startup failed (${errorName}). Check Atlas network access, database-user credentials, the database name, and MONGODB_URI formatting. Error details are omitted to protect credentials.`);
  process.exit(1);
}

const server = app.listen(port, () => console.info(`Betoch API listening on port ${port}`));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
