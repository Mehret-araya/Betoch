import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { File } from 'node:buffer';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { GridFSBucket } from 'mongodb';
import { connectDatabase } from '../dist/config/database.js';
import { User } from '../dist/models/User.js';
import { Property } from '../dist/models/Property.js';
import { Neighborhood } from '../dist/models/Neighborhood.js';
import { Landmark } from '../dist/models/Landmark.js';
import { VisitRequest } from '../dist/models/VisitRequest.js';
import { ContactMessage } from '../dist/models/ContactMessage.js';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const { default: app } = await import('../dist/app.js');

test('Atlas-backed registration, search, visits, contact inbox, and GridFS workflows', async () => {
  assert.ok(process.env.MONGODB_URI, 'Set MONGODB_URI in apps/api/.env to run this integration test');
  assert.ok(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32, 'Set JWT_SECRET in apps/api/.env');

  const runId = randomUUID();
  const prefix = `Betoch integration ${runId}`;
  const landlordEmail = `landlord-${runId}@example.com`;
  const tenantEmail = `tenant-${runId}@example.com`;
  const secondTenantEmail = `tenant2-${runId}@example.com`;
  const adminEmail = `admin-${runId}@example.com`;
  const testEmails = [landlordEmail, tenantEmail, secondTenantEmail, adminEmail];
  const password = `BetochTest-${randomUUID()}-Aa1!`;
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let testNeighborhoodId;
  let testLandmarkId;
  let testLandlordId;
  let imageId;

  async function request(path, { method = 'GET', body, token } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    return fetch(`${origin}${path}`, {
      method,
      headers,
      ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
    });
  }

  try {
    await connectDatabase(process.env.MONGODB_URI);
    await Promise.all([User.init(), Property.init(), Neighborhood.init(), Landmark.init(), VisitRequest.init(), ContactMessage.init()]);
    const readiness = await request('/api/health');
    assert.equal(readiness.status, 200);
    assert.deepEqual(await readiness.json(), { status: 'ok', service: 'betoch-api', database: 'connected' });
    const configuredOrigin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',')[0].trim();
    const corsResponse = await fetch(`${origin}/api/health`, { headers: { Origin: configuredOrigin } });
    assert.equal(corsResponse.headers.get('access-control-allow-origin'), configuredOrigin, 'API CORS uses the value loaded from the API environment');

    const neighborhood = await Neighborhood.create({ name: prefix, city: 'Addis Ababa', center: { type: 'Point', coordinates: [38.7, 9.0] } });
    testNeighborhoodId = neighborhood._id;
    const landmark = await Landmark.create({ name: prefix, neighborhood: neighborhood._id, location: { type: 'Point', coordinates: [38.7, 9.0] } });
    testLandmarkId = landmark._id;

    const register = async (email, role) => {
      const response = await request('/api/auth/register', { method: 'POST', body: { name: `${role} ${runId.slice(0, 8)}`, email, password, role } });
      assert.equal(response.status, 201, `register ${role}`);
      return response.json();
    };
    const landlord = await register(landlordEmail, 'LANDLORD');
    const tenant = await register(tenantEmail, 'TENANT');
    const secondTenant = await register(secondTenantEmail, 'TENANT');
    testLandlordId = landlord.user.id;
    assert.equal('passwordHash' in landlord.user, false);

    const duplicate = await request('/api/auth/register', { method: 'POST', body: { name: 'Duplicate account', email: landlordEmail, password, role: 'LANDLORD' } });
    assert.equal(duplicate.status, 409, 'duplicate email is rejected by the unique index');
    const badLogin = await request('/api/auth/login', { method: 'POST', body: { email: landlordEmail, password: 'WrongIntegrationPass123!' } });
    assert.equal(badLogin.status, 401);
    const landlordLoginResponse = await request('/api/auth/login', { method: 'POST', body: { email: landlordEmail, password } });
    assert.equal(landlordLoginResponse.status, 200);
    const landlordLogin = await landlordLoginResponse.json();
    assert.ok(landlordLogin.token);
    const tenantMe = await request('/api/auth/me', { token: tenant.token });
    assert.equal(tenantMe.status, 200);
    const profile = await request('/api/auth/me', { method: 'PATCH', token: tenant.token, body: { name: `Updated ${runId.slice(0, 8)}`, phone: '+251911000000' } });
    assert.equal(profile.status, 200);
    const forbiddenListing = await request('/api/properties', { method: 'POST', token: tenant.token, body: {} });
    assert.equal(forbiddenListing.status, 403);

    const admin = await User.create({ name: `Integration admin ${runId.slice(0, 8)}`, email: adminEmail, role: 'ADMIN', passwordHash: await bcrypt.hash(password, 12) });
    const adminLoginResponse = await request('/api/auth/login', { method: 'POST', body: { email: adminEmail, password } });
    assert.equal(adminLoginResponse.status, 200);
    const adminLogin = await adminLoginResponse.json();
    const testUserAdmin = await request(`/api/admin/users/${tenant.user.id}/status`, { method: 'PATCH', token: adminLogin.token, body: { isActive: false } });
    assert.equal(testUserAdmin.status, 200);
    assert.equal((await request('/api/auth/me', { token: tenant.token })).status, 401, 'deactivation invalidates existing JWT access');
    assert.equal((await request('/api/auth/login', { method: 'POST', body: { email: tenantEmail, password } })).status, 403);
    await User.updateOne({ _id: tenant.user.id }, { $set: { isActive: true } });

    const createListing = async (index, rent) => {
      const response = await request('/api/properties', {
        method: 'POST', token: landlord.token,
        body: { title: `${prefix} home ${index}`, description: `Integration listing ${index} for checking persisted search and property workflows.`, rent, houseType: 'APARTMENT', bedrooms: 2, bathrooms: 1, neighborhood: String(neighborhood._id), coordinates: [38.7, 9.0] },
      });
      assert.equal(response.status, 201, `create listing ${index}`);
      const data = await response.json();
      assert.equal(data.property.status, 'PENDING');
      const approve = await request(`/api/admin/properties/${data.property._id}/moderation`, { method: 'PATCH', token: adminLogin.token, body: { status: 'AVAILABLE' } });
      assert.equal(approve.status, 200, `moderate listing ${index}`);
      return data.property;
    };
    const properties = [];
    for (const [index, rent] of [20000, 25000, 30000, 35000].entries()) properties.push(await createListing(index + 1, rent));
    const reportResponse = await request('/api/admin/reports', { token: adminLogin.token });
    assert.equal(reportResponse.status, 200);
    const report = await reportResponse.json();
    assert.ok(report.propertiesByStatus.some((item) => item._id === 'AVAILABLE' && item.count >= 4));
    assert.ok(report.usersByRole.some((item) => item._id.role === 'LANDLORD' && item.count >= 1));

    const searchParams = new URLSearchParams({ neighborhood: prefix, limit: '2', page: '1', sort: 'price_asc' });
    const firstPageResponse = await request(`/api/properties?${searchParams}`);
    assert.equal(firstPageResponse.status, 200);
    const firstPage = await firstPageResponse.json();
    assert.deepEqual(firstPage.properties.map((property) => property.rent), [20000, 25000]);
    assert.deepEqual(firstPage.pagination, { page: 1, limit: 2, total: 4, pages: 2 });
    searchParams.set('page', '2');
    const secondPage = await (await request(`/api/properties?${searchParams}`)).json();
    assert.deepEqual(secondPage.properties.map((property) => property.rent), [30000, 35000]);

    const landmarkParams = new URLSearchParams({ landmark: String(landmark._id), maxDistanceKm: '1', limit: '2', page: '1' });
    const nearby = await (await request(`/api/properties?${landmarkParams}`)).json();
    assert.equal(nearby.pagination.total, 4);
    assert.ok(Object.values(nearby.distancesKm).every((distance) => distance === 0));
    const details = await (await request(`/api/properties/${properties[0]._id}`)).json();
    assert.equal(details.priceAssessment.label, 'BELOW MARKET');
    assert.equal(details.priceAssessment.averageRent, 30000);

    const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pS8AAAAASUVORK5CYII=', 'base64');
    const imageForm = new FormData();
    imageForm.append('images', new File([pngBytes], 'integration.png', { type: 'image/png' }));
    const upload = await request(`/api/properties/${properties[0]._id}/images`, { method: 'POST', token: landlord.token, body: imageForm });
    assert.equal(upload.status, 201, 'GridFS upload succeeds');
    const uploadData = await upload.json();
    const imageUrl = uploadData.images.at(-1);
    imageId = imageUrl.split('/').at(-1);
    const imageRead = await request(imageUrl);
    assert.equal(imageRead.status, 200);
    assert.match(imageRead.headers.get('content-type'), /image\/png/);
    assert.deepEqual(Buffer.from(await imageRead.arrayBuffer()), pngBytes);
    const imageDelete = await request(`/api/properties/${properties[0]._id}/images/${imageId}`, { method: 'DELETE', token: landlord.token });
    assert.equal(imageDelete.status, 200);
    assert.equal((await request(imageUrl)).status, 404);
    imageId = undefined;

    const contactResponse = await request('/api/contact', { method: 'POST', body: { name: 'Integration visitor', email: tenantEmail, subject: `${prefix} support`, message: 'This is a temporary integration contact message for persistence verification.' } });
    assert.equal(contactResponse.status, 201);
    const createdContact = await contactResponse.json();
    const inboxResponse = await request('/api/admin/contacts', { token: adminLogin.token });
    assert.equal(inboxResponse.status, 200);
    assert.ok((await inboxResponse.json()).contacts.some((item) => String(item._id) === String(createdContact.id)));
    const contactStatus = await request(`/api/admin/contacts/${createdContact.id}/status`, { method: 'PATCH', token: adminLogin.token, body: { status: 'REVIEWED' } });
    assert.equal(contactStatus.status, 200);

    const preferredAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
    const visitBody = { propertyId: String(properties[0]._id), preferredAt, message: 'Temporary integration visit request.' };
    const firstVisitResponse = await request('/api/visits', { method: 'POST', token: tenant.token, body: visitBody });
    assert.equal(firstVisitResponse.status, 201);
    const firstVisit = await firstVisitResponse.json();
    assert.equal((await request('/api/visits', { method: 'POST', token: tenant.token, body: visitBody })).status, 409, 'duplicate pending visit is rejected');
    assert.equal((await request(`/api/visits/${firstVisit.visit._id}/status`, { method: 'PATCH', token: tenant.token, body: { status: 'APPROVED' } })).status, 403);
    const approved = await request(`/api/visits/${firstVisit.visit._id}/status`, { method: 'PATCH', token: landlord.token, body: { status: 'APPROVED' } });
    assert.equal(approved.status, 200);

    const secondVisitResponse = await request('/api/visits', { method: 'POST', token: secondTenant.token, body: visitBody });
    assert.equal(secondVisitResponse.status, 201);
    const secondVisit = await secondVisitResponse.json();
    const conflictingApproval = await request(`/api/visits/${secondVisit.visit._id}/status`, { method: 'PATCH', token: landlord.token, body: { status: 'APPROVED' } });
    assert.equal(conflictingApproval.status, 409, 'same-property same-day approved conflict is rejected');

    const stats = await request('/api/properties/mine/stats', { token: landlord.token });
    assert.equal(stats.status, 200);
    const landlordStats = await stats.json();
    assert.equal(landlordStats.properties.total, 4);
    assert.ok(landlordStats.visits.pending >= 1);
    assert.ok(landlordStats.byProperty[String(properties[0]._id)].approved >= 1);

    const rented = await request(`/api/properties/${properties[0]._id}`, { method: 'PATCH', token: landlord.token, body: { status: 'RENTED' } });
    assert.equal(rented.status, 200);
    const visitsAfterRental = await (await request('/api/visits', { token: secondTenant.token })).json();
    assert.equal(visitsAfterRental.visits.find((visit) => String(visit._id) === String(secondVisit.visit._id)).status, 'REJECTED');
    assert.equal((await request('/api/visits', { method: 'POST', token: secondTenant.token, body: { ...visitBody, preferredAt: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString() } })).status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
      const testProperties = testLandlordId
        ? await Property.find({ landlord: testLandlordId, title: { $regex: `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` } }).select('_id').lean()
        : [];
      const propertyIds = testProperties.map((property) => property._id);
      if (testLandlordId) {
        const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: 'propertyImages' });
        const files = await bucket.find({ 'metadata.ownerId': String(testLandlordId) }).toArray();
        await Promise.allSettled(files.map((file) => bucket.delete(file._id)));
      }
      if (propertyIds.length) {
        await VisitRequest.deleteMany({ property: { $in: propertyIds } });
        await Property.deleteMany({ _id: { $in: propertyIds } });
      }
      if (testEmails.length) {
        await ContactMessage.deleteMany({ email: tenantEmail, subject: { $regex: `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` } });
        await User.deleteMany({ email: { $in: testEmails } });
      }
      if (testLandmarkId) await Landmark.deleteOne({ _id: testLandmarkId });
      if (testNeighborhoodId) await Neighborhood.deleteOne({ _id: testNeighborhoodId });
      await mongoose.disconnect();
    }
    if (imageId && testLandlordId && mongoose.connection.readyState === 1) {
      await new GridFSBucket(mongoose.connection.db, { bucketName: 'propertyImages' }).delete(new mongoose.Types.ObjectId(imageId)).catch(() => {});
    }
  }
});
