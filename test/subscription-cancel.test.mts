// Stopping Razorpay auto-pay after a refund (src/lib/subscription-cancel-rules.ts).  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recurringSubscriptionIds, isAlreadyStopped } from '../src/lib/subscription-cancel-rules.ts';

test('only real Razorpay subscriptions are stopped, each once', () => {
  assert.deepEqual(recurringSubscriptionIds('sub_A', 'sub_A', null, undefined, 'MANUAL-1234', ''), ['sub_A']);
  assert.deepEqual(recurringSubscriptionIds('sub_old', 'sub_new'), ['sub_old', 'sub_new']);
  assert.deepEqual(recurringSubscriptionIds(null), []);
});

test('an already-cancelled subscription counts as stopped', () => {
  assert.equal(isAlreadyStopped({ error: { description: 'Subscription is not cancellable in cancelled status.' } }), true);
  assert.equal(isAlreadyStopped({ error: { description: 'Subscription is not cancellable in completed status.' } }), true);
  assert.equal(isAlreadyStopped({ message: 'Authentication failed' }), false);
  assert.equal(isAlreadyStopped(undefined), false);
});
