import test from 'node:test';
import assert from 'node:assert/strict';
import { priceAssessment } from '../dist/utils/pricing.js';

test('price assessment requires at least three comparables', () => {
  assert.equal(priceAssessment(100, [90, 100]).label, 'NOT ENOUGH DATA');
});

test('price assessment applies the documented threshold bands', () => {
  assert.equal(priceAssessment(89, [100, 100, 100]).label, 'BELOW MARKET');
  assert.equal(priceAssessment(90, [100, 100, 100]).label, 'FAIR PRICE');
  assert.equal(priceAssessment(110, [100, 100, 100]).label, 'FAIR PRICE');
  assert.equal(priceAssessment(111, [100, 100, 100]).label, 'ABOVE AVERAGE');
});

test('price estimates include the platform-listings disclaimer', () => {
  assert.match(priceAssessment(100, []).disclaimer, /not an official market price/i);
});
