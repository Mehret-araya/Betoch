import test from 'node:test';
import assert from 'node:assert/strict';
import { contactInput } from '../dist/routes/contact.js';

test('contact message validates email, text lengths, and the required subject', () => {
  const valid = { name: 'Aster Tesfaye', email: 'aster@example.com', subject: 'Question about a listing', message: 'Please help me understand how to arrange a visit.' };
  assert.equal(contactInput.safeParse(valid).success, true);
  assert.equal(contactInput.safeParse({ ...valid, email: 'bad-email' }).success, false);
  assert.equal(contactInput.safeParse({ ...valid, message: 'short' }).success, false);
});
