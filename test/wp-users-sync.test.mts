import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSubscriptionPlansFromWpOrder,
  normalizeWpUserRecord,
  parseWpRegisteredIst,
  shouldReplaceUserPlan,
} from '../src/lib/wp-users-transform.ts';

test('normalizeWpUserRecord normalizes email, name, meta arrays, and IST signup date', () => {
  const row = normalizeWpUserRecord({
    ID: 42,
    user_login: 'RamaLearner',
    user_email: '  RAMA@Example.COM ',
    display_name: '',
    user_registered: '2026-08-15 10:30:00',
    meta: {
      first_name: ['Rama'],
      last_name: ['Sarma'],
      billing_phone: ['9876543210'],
      billing_city: 'Bengaluru',
      billing_state: ['KA'],
      billing_country: ['IN'],
      billing_postcode: ['560001'],
    },
  });

  assert.ok(row);
  assert.equal(row.email, 'rama@example.com');
  assert.equal(row.name, 'Rama Sarma');
  assert.equal(row.phone, '9876543210');
  assert.equal(row.city, 'Bengaluru');
  assert.equal(row.state, 'KA');
  assert.equal(row.country, 'IN');
  assert.equal(row.zipCode, '560001');
  assert.equal(row.plan, 'FREE');
  assert.equal(row.createdAt.toISOString(), parseWpRegisteredIst('2026-08-15 10:30:00').toISOString());
});

test('extractSubscriptionPlansFromWpOrder extracts GOLD/PLATINUM plans with exact start & end dates and skips cancelled orders', () => {
  const cancelled = extractSubscriptionPlansFromWpOrder({
    ID: 100,
    status: 'cancelled',
    date_created: '2026-09-20 08:00:00',
    billing_email: 'user@example.com',
    items: [{ name: 'Platinum Annual' }],
  });
  assert.equal(cancelled.length, 0);

  const plans = extractSubscriptionPlansFromWpOrder({
    ID: 101,
    status: 'completed',
    date_created: '2026-09-20 08:00:00',
    billing_email: 'User@Example.com',
    items: [{ name: 'Platinum Annual Membership' }],
  });
  assert.equal(plans.length, 1);
  assert.equal(plans[0].email, 'user@example.com');
  assert.equal(plans[0].plan, 'PLATINUM');
  assert.equal(plans[0].interval, 'YEARLY');
  assert.equal(
    plans[0].expiresAt.getTime() - plans[0].startedAt.getTime(),
    365 * 86400000
  );
});

test('shouldReplaceUserPlan upgrades FREE users and keeps the furthest active expiry', () => {
  const now = new Date('2026-12-15T00:00:00.000Z');
  const olderGold = {
    email: 'a@example.com',
    plan: 'GOLD' as const,
    interval: 'YEARLY' as const,
    startedAt: new Date('2025-10-01T00:00:00.000Z'),
    expiresAt: new Date('2026-10-01T00:00:00.000Z'),
  };
  const activePlatinum = {
    email: 'a@example.com',
    plan: 'PLATINUM' as const,
    interval: 'YEARLY' as const,
    startedAt: new Date('2026-11-01T00:00:00.000Z'),
    expiresAt: new Date('2027-11-01T00:00:00.000Z'),
  };

  assert.equal(shouldReplaceUserPlan({ plan: 'FREE' }, olderGold, now), true);
  assert.equal(
    shouldReplaceUserPlan(
      { plan: 'PLATINUM', planExpiresAt: '2027-11-01T00:00:00.000Z' },
      olderGold,
      now
    ),
    false
  );
  assert.equal(
    shouldReplaceUserPlan(
      { plan: 'GOLD', planExpiresAt: '2027-01-01T00:00:00.000Z' },
      activePlatinum,
      now
    ),
    true
  );
  // Lifetime / null-expiry manual grant should not be overwritten
  assert.equal(
    shouldReplaceUserPlan({ plan: 'PLATINUM', planExpiresAt: null }, olderGold, now),
    false
  );
});
