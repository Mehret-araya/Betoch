import test from 'node:test';
import assert from 'node:assert/strict';
import { haversineKm } from '../dist/utils/geo.js';

test('Haversine returns zero for the same coordinate', () => {
  assert.equal(haversineKm([38.7578, 9.0054], [38.7578, 9.0054]), 0);
});

test('Haversine calculates a plausible Addis Ababa distance', () => {
  const boleToPiazza = haversineKm([38.7909, 8.9806], [38.7578, 9.0353]);
  assert.ok(boleToPiazza > 6 && boleToPiazza < 8, `distance was ${boleToPiazza} km`);
});
