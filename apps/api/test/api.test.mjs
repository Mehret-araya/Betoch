import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/app.js';
import { errorHandler } from '../dist/middleware/errors.js';

let server;
let origin;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

test('health endpoint reports database readiness instead of API process-only status', async () => {
  const response = await fetch(`${origin}/api/health`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: 'degraded', service: 'betoch-api', database: 'disconnected' });
});

test('OpenAPI endpoint documents contact and landlord statistics workflows', async () => {
  const response = await fetch(`${origin}/api/openapi.json`);
  const document = await response.json();
  assert.equal(response.status, 200);
  assert.equal(document.openapi, '3.0.3');
  assert.equal(document.paths['/api/contact'].post.summary, 'Send a contact message');
  assert.equal(document.paths['/api/properties/mine/stats'].get.summary, 'Get landlord property and visit statistics');
  assert.equal(document.paths['/api/properties'].get.summary, 'Search available homes');
  assert.deepEqual(document.paths['/api/properties'].post.security, [{ bearerAuth: [] }]);
  assert.equal(document.paths['/api/properties/{id}'].get.parameters[0].name, 'id');
  assert.ok(document.paths['/api/visits'].post.requestBody);
});

test('unknown routes return a safe JSON 404', async () => {
  const response = await fetch(`${origin}/api/no-such-route`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'Route not found' });
});

test('unexpected server errors do not expose raw details in responses or logs', () => {
  let responseStatus;
  let responseBody;
  const logged = [];
  const originalConsoleError = console.error;
  console.error = (...args) => logged.push(args);
  try {
    errorHandler(new Error('mongodb+srv://user:password@example.invalid/private'), {}, {
      status(code) { responseStatus = code; return this; },
      json(body) { responseBody = body; return this; },
    }, () => {});
  } finally {
    console.error = originalConsoleError;
  }
  assert.equal(responseStatus, 500);
  assert.deepEqual(responseBody, { error: 'Internal server error' });
  assert.equal(JSON.stringify(logged).includes('password'), false);
  assert.equal(JSON.stringify(logged).includes('example.invalid'), false);
});

test('login rejects invalid input before touching the database', async () => {
  const response = await fetch(`${origin}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'not-an-email', password: 'short' }) });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'Validation failed');
});

test('listing creation is protected by authentication and role middleware', async () => {
  const response = await fetch(`${origin}/api/properties`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Sign in to continue' });
});

test('invalid JWTs are rejected before protected handlers run', async () => {
  const response = await fetch(`${origin}/api/auth/me`, { headers: { Authorization: 'Bearer invalid.token.value' } });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Your session is invalid or expired' });
});

test('landlord statistics are protected by authentication', async () => {
  const response = await fetch(`${origin}/api/properties/mine/stats`);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Sign in to continue' });
});

test('admin contact inbox is protected by authentication', async () => {
  const response = await fetch(`${origin}/api/admin/contacts`);
  assert.equal(response.status, 401);
});

test('admin reports are protected by authentication', async () => {
  const response = await fetch(`${origin}/api/admin/reports`);
  assert.equal(response.status, 401);
});

test('contact messages reject invalid content without a database connection', async () => {
  const response = await fetch(`${origin}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Aster', email: 'bad', subject: 'Hi', message: 'short' }) });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'Validation failed');
});

test('contact honeypot responds successfully without writing to MongoDB', async () => {
  const response = await fetch(`${origin}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Aster Tesfaye', email: 'aster@example.com', subject: 'Question about a listing', message: 'Please help me understand how to arrange a visit.', website: 'spam-link' }) });
  assert.equal(response.status, 202);
});
