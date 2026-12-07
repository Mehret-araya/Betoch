import test from 'node:test';
import assert from 'node:assert/strict';
import { addisCalendarDay, visitTransitionError } from '../dist/utils/visitRules.js';

test('visit calendar dates use Addis Ababa local dates (UTC+3)', () => {
  assert.equal(addisCalendarDay(new Date('2025-01-01T22:00:00.000Z')), '2025-01-02');
  assert.equal(addisCalendarDay(new Date('2025-01-02T08:00:00.000Z')), '2025-01-02');
});

test('only the requesting tenant can cancel a pending request', () => {
  assert.equal(visitTransitionError('PENDING', 'CANCELLED', 'TENANT', 'tenant-1', 'tenant-1', 'landlord-1'), null);
  assert.match(visitTransitionError('PENDING', 'CANCELLED', 'TENANT', 'tenant-2', 'tenant-1', 'landlord-1'), /requesting tenant/);
});

test('only the property landlord or an admin can resolve a visit', () => {
  assert.equal(visitTransitionError('PENDING', 'APPROVED', 'LANDLORD', 'landlord-1', 'tenant-1', 'landlord-1'), null);
  assert.equal(visitTransitionError('PENDING', 'REJECTED', 'ADMIN', 'admin-1', 'tenant-1', 'landlord-1'), null);
  assert.match(visitTransitionError('PENDING', 'APPROVED', 'TENANT', 'tenant-1', 'tenant-1', 'landlord-1'), /landlord/);
});

test('resolved visits cannot be changed again', () => {
  assert.match(visitTransitionError('APPROVED', 'CANCELLED', 'TENANT', 'tenant-1', 'tenant-1', 'landlord-1'), /already been resolved/);
});
