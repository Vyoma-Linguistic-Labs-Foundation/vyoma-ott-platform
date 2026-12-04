// Access rules (src/lib/access.ts). Run: npm test  (Node 22+, no extra dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasAccess, effectiveInterval } from '../src/lib/access.ts';

const day = 864e5;
const now = Date.now();
const bundle = (courseIds: string[], expiresAt: Date | null = null) =>
  ({ expiresAt, bundle: { courses: courseIds.map(id => ({ id })) } });

test('free content is open to everyone', () => {
  assert.equal(hasAccess(null, 'FREE', 'c1'), true);
  assert.equal(hasAccess(null, null, 'c1'), true);
});

test('gold and platinum tiers', () => {
  assert.equal(hasAccess({ plan: 'GOLD', planInterval: 'MONTHLY' }, 'GOLD', 'c1'), true);
  assert.equal(hasAccess({ plan: 'GOLD', planInterval: 'MONTHLY' }, 'PLATINUM', 'c1'), false);
  assert.equal(hasAccess({ plan: 'PLATINUM', planInterval: 'MONTHLY' }, 'GOLD_YEARLY', 'c1'), true);
  assert.equal(hasAccess({ plan: 'PLATINUM', planInterval: 'MONTHLY' }, 'PLATINUM_YEARLY', 'c1'), false);
  assert.equal(hasAccess({ plan: 'PLATINUM', planInterval: 'YEARLY' }, 'PLATINUM_YEARLY', 'c1'), true);
  assert.equal(hasAccess(null, 'GOLD', 'c1'), false);
});

test('missing interval is inferred from the paid period, otherwise monthly', () => {
  assert.equal(effectiveInterval({ plan: 'GOLD' }), 'MONTHLY');
  assert.equal(effectiveInterval({ planInterval: 'yearly' }), 'YEARLY');
  const yearly = { plan: 'GOLD', planStartedAt: new Date(now - 10 * day), planExpiresAt: new Date(now + 355 * day) };
  const monthly = { plan: 'GOLD', planStartedAt: new Date(now - 10 * day), planExpiresAt: new Date(now + 20 * day) };
  assert.equal(hasAccess(yearly, 'GOLD_YEARLY', 'c1'), true);
  assert.equal(hasAccess(monthly, 'GOLD_YEARLY', 'c1'), false);
  assert.equal(hasAccess({ plan: 'GOLD' }, 'GOLD_YEARLY', 'c1'), false);
});

test('individual purchases and bundles unlock PAID courses', () => {
  assert.equal(hasAccess({ purchases: [{ courseId: 'c1' }] }, 'PAID', 'c1'), true);
  assert.equal(hasAccess({ purchases: [{ courseId: 'c2' }] }, 'PAID', 'c1'), false);
  assert.equal(hasAccess({ bundlePurchases: [bundle(['c1'])] }, 'PAID', 'c1'), true);
  assert.equal(hasAccess({ bundlePurchases: [bundle(['c1'], new Date(now - day))] }, 'PAID', 'c1'), false);
  assert.equal(hasAccess({ bundlePurchases: [bundle(['c1'], new Date(now + day))] }, 'PAID', 'c1'), true);
});

test('unknown tiers and levels grant nothing', () => {
  assert.equal(hasAccess({ plan: 'ABROAD' }, 'PLATINUM', 'c1'), false);
  assert.equal(hasAccess({ plan: 'PLATINUM', planInterval: 'YEARLY' }, 'SOMETHING_ELSE', 'c1'), false);
});
