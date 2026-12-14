// Add-plan form validation and payment error wording.  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validatePlanForm } from '../src/lib/plan-form.ts';
import { describeRazorpayError } from '../src/lib/razorpay-errors.ts';

test('add-plan form reports every problem at once', () => {
  const e = validatePlanForm({ name: '', interval: 'MONTHLY', priceINR: '', priceUSD: '-1' });
  assert.deepEqual(Object.keys(e).sort(), ['name', 'priceINR', 'priceUSD']);
  assert.deepEqual(validatePlanForm({ name: 'GOLD', interval: 'YEARLY', priceINR: '399', priceUSD: '25' }), {});
  assert.ok(validatePlanForm({ name: 'GOLD', interval: 'YEARLY', priceINR: '39.999', priceUSD: '25' }).priceINR);
  assert.ok(validatePlanForm({ name: '9X', interval: 'YEARLY', priceINR: '1', priceUSD: '1' }).name);
  assert.ok(validatePlanForm({ name: 'GOLD', interval: 'HOURLY', priceINR: '1', priceUSD: '1' }).interval);
});

test('payment errors say what actually went wrong', () => {
  assert.match(describeRazorpayError({ statusCode: 401, error: { description: 'Authentication failed' } }), /rejected the connection/);
  assert.match(describeRazorpayError(new Error('Razorpay credentials missing. Please configure')), /not set up yet/);
  assert.match(describeRazorpayError({ statusCode: 400, error: { description: 'Currency USD is not supported' } }), /currency/);
  assert.match(describeRazorpayError({ statusCode: 503 }), /did not respond/);
  assert.match(describeRazorpayError({ statusCode: 400, error: { description: 'The receipt field is too long' } }), /receipt field is too long/);
});
