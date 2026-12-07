import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLandlordStats, landlordAggregateMatch } from '../dist/utils/landlordStats.js';
import mongoose from 'mongoose';

test('landlord aggregation match uses ObjectId and admin match remains unrestricted', () => {
  const id = new mongoose.Types.ObjectId().toString();
  const match = landlordAggregateMatch('LANDLORD', id);
  assert.ok(match.landlord instanceof mongoose.Types.ObjectId);
  assert.equal(match.landlord.toString(), id);
  assert.deepEqual(landlordAggregateMatch('ADMIN', id), {});
});

test('landlord analytics report property statuses, visit statuses, and per-listing totals', () => {
  const result = buildLandlordStats(
    [{ _id: 'AVAILABLE', count: 2 }, { _id: 'PENDING', count: 1 }],
    [{ _id: 'PENDING', count: 3 }, { _id: 'APPROVED', count: 1 }],
    [
      { _id: { property: 'p1', status: 'PENDING' }, count: 2 },
      { _id: { property: 'p1', status: 'APPROVED' }, count: 1 },
      { _id: { property: 'p2', status: 'PENDING' }, count: 1 },
    ],
  );
  assert.deepEqual(result.properties, { available: 2, pending: 1, total: 3 });
  assert.deepEqual(result.visits, { pending: 3, approved: 1, total: 4 });
  assert.deepEqual(result.byProperty.p1, { pending: 2, total: 3, approved: 1 });
  assert.deepEqual(result.byProperty.p2, { pending: 1, total: 1 });
});
