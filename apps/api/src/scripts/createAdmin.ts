import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { connectDatabase } from '../config/database.js';
import { User } from '../models/User.js';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const { MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!MONGODB_URI || !ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
  throw new Error('Set MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD (at least 12 characters) to create an admin.');
}
await connectDatabase(MONGODB_URI);
if (await User.exists({ role: 'ADMIN' })) throw new Error('An admin already exists; bootstrap is restricted to an empty admin roster.');
const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
const user = await User.create({ name: ADMIN_NAME, email: ADMIN_EMAIL, passwordHash, role: 'ADMIN' });
console.info(`Created admin account: ${user.email}`);
process.exit(0);
