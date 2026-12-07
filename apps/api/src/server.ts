import 'dotenv/config';
import app from './app.js';
import { connectDatabase } from './config/database.js';
import { User } from './models/User.js';
import { Property } from './models/Property.js';
import { Neighborhood } from './models/Neighborhood.js';
import { Landmark } from './models/Landmark.js';
import { VisitRequest } from './models/VisitRequest.js';
import { ContactMessage } from './models/ContactMessage.js';

const port = Number(process.env.PORT) || 4000;
const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) throw new Error('MONGODB_URI is required');
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');

await connectDatabase(mongoUri);
await Promise.all([User.init(), Property.init(), Neighborhood.init(), Landmark.init(), VisitRequest.init(), ContactMessage.init()]);
const server = app.listen(port, () => console.info(`Betoch API listening on port ${port}`));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
