// Stopping Razorpay auto-pay after a refund (src/lib/subscription-cancel-rules.ts).  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recurringSubscriptionIds, isAlreadyStopped, paidUntil, effectivePlanEnd, RENEWAL_GRACE_DAYS, refundEligibility } from '../src/lib/subscription-cancel-rules.ts';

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

test('cancelling keeps access until the end of the paid period', () => {
  const now = Date.parse('2026-12-14T00:00:00Z');
  const ourExpiry = '2027-06-01T00:00:00Z';
  const razorpayEnd = Date.parse('2027-06-03T00:00:00Z') / 1000;
  assert.equal(paidUntil(ourExpiry, razorpayEnd, now).toISOString(), '2027-06-03T00:00:00.000Z'); // later of the two
  assert.equal(paidUntil(ourExpiry, null, now).toISOString(), '2027-06-01T00:00:00.000Z');
  assert.equal(paidUntil(null, razorpayEnd, now).toISOString(), '2027-06-03T00:00:00.000Z');
  assert.equal(paidUntil('2026-01-01T00:00:00Z', null, now).getTime(), now); // never in the past
  assert.equal(paidUntil('not a date', undefined, now).getTime(), now);
});

test('auto-renewing members get a grace period while a failed renewal is retried', () => {
  const end = new Date('2026-12-14T00:00:00Z');
  assert.equal(RENEWAL_GRACE_DAYS, 3);
  assert.equal(effectivePlanEnd(end, 'sub_X').toISOString(), '2026-12-17T00:00:00.000Z');
  assert.equal(effectivePlanEnd(end, null).toISOString(), end.toISOString()); // auto-renew off: ends on time
  assert.equal(effectivePlanEnd(end, 'MANUAL-1').toISOString(), end.toISOString());
});

test('refund eligibility follows the published policy', () => {
  const now = Date.parse('2026-12-14T12:00:00Z');
  const at = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000);
  const base = { type: 'SUBSCRIPTION', productName: 'Vyoma GOLD (YEARLY)', usedSincePurchase: false, isFirstSubscription: true, now };
  assert.equal(refundEligibility({ ...base, createdAt: at(5) }).code, 'CANCEL_12H');
  assert.equal(refundEligibility({ ...base, createdAt: at(5), usedSincePurchase: true }).code, 'GUARANTEE_30D'); // used, but annual guarantee
  assert.equal(refundEligibility({ ...base, createdAt: at(24 * 29) }).code, 'GUARANTEE_30D');
  assert.equal(refundEligibility({ ...base, createdAt: at(24 * 31) }).code, 'OUTSIDE');
  assert.equal(refundEligibility({ ...base, createdAt: at(24 * 3), isFirstSubscription: false }).code, 'OUTSIDE'); // renewal
  assert.equal(refundEligibility({ ...base, productName: 'Vyoma GOLD (MONTHLY)', createdAt: at(24 * 3) }).code, 'OUTSIDE');
  assert.equal(refundEligibility({ ...base, type: 'COURSE', productName: 'Gita', createdAt: at(2) }).code, 'CANCEL_12H');
  assert.equal(refundEligibility({ ...base, type: 'COURSE', productName: 'Gita', createdAt: at(2), usedSincePurchase: true }).code, 'OUTSIDE');
});
