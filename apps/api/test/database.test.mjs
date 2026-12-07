import test from 'node:test';
import assert from 'node:assert/strict';
import { connectDatabase } from '../dist/config/database.js';

test('database connection rejects non-MongoDB URI schemes without connecting', async () => {
  await assert.rejects(
    connectDatabase('https://example.invalid/database'),
    { message: 'MONGODB_URI must use a mongodb:// or mongodb+srv:// connection string.' },
  );
});
