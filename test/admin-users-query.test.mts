import assert from 'node:assert/strict';
import test from 'node:test';
import { getPlanCycleSummary } from '../src/lib/access.ts';
import {
  buildAdminUsersWhere,
  formatUserDirectoryRow,
  normalizeUsersPageSize,
} from '../src/lib/admin-users-query.ts';

test('normalizeUsersPageSize restricts page sizes to approved directory presets', () => {
  assert.equal(normalizeUsersPageSize(undefined), 100);
  assert.equal(normalizeUsersPageSize('500'), 500);
  assert.equal(normalizeUsersPageSize('1000'), 1000);
  assert.equal(normalizeUsersPageSize('9999'), 100);
});

test('buildAdminUsersWhere filters paid users, active status, expiring soon, and text search cleanly', () => {
  const now = new Date('2026-12-14T12:00:00.000Z');

  assert.deepEqual(buildAdminUsersWhere({ plan: 'PAID' }, now), {
    plan: { in: ['GOLD', 'PLATINUM'] },
  });

  const activeWhere = buildAdminUsersWhere({ planStatus: 'ACTIVE', q: 'prasanna' }, now);
  assert.equal(Array.isArray(activeWhere.AND), true);
  assert.equal(activeWhere.AND.length, 2);
});

test('formatUserDirectoryRow formats active GOLD/PLATINUM start/end dates and FREE users accurately', () => {
  const now = new Date('2026-12-14T10:00:00.000Z');

  const goldRaw = {
    id: 'u1',
    name: 'Spa',
    email: 'spa@example.com',
    role: 'USER',
    plan: 'GOLD',
    planInterval: 'MONTHLY',
    planStartedAt: new Date('2026-11-18T04:14:35.000Z'),
    planExpiresAt: new Date('2026-12-18T04:14:35.000Z'),
    createdAt: new Date('2026-05-14T10:09:12.000Z'),
    country: 'IN',
  };
  const goldUser = formatUserDirectoryRow(goldRaw, getPlanCycleSummary(goldRaw, now));

  assert.equal(goldUser.name, 'Spa');
  assert.equal(goldUser.email, 'spa@example.com');
  assert.equal(goldUser.plan, 'GOLD');
  assert.equal(goldUser.isPaid, true);
  assert.equal(goldUser.expired, false);
  assert.equal(goldUser.remainingDays, 4);
  assert.equal(goldUser.startDateLabel, '18 Nov 2026');
  assert.equal(goldUser.endDateLabel, '18 Dec 2026');
  assert.equal(goldUser.statusLabel, 'Active (4d left)');

  const freeRaw = {
    id: 'u2',
    name: null,
    email: 'free@example.com',
    role: 'USER',
    plan: 'FREE',
    planInterval: null,
    planStartedAt: null,
    planExpiresAt: null,
    createdAt: new Date('2026-05-14T10:09:12.000Z'),
    country: 'US',
  };
  const freeUser = formatUserDirectoryRow(freeRaw, getPlanCycleSummary(freeRaw, now));

  assert.equal(freeUser.name, 'Anonymous');
  assert.equal(freeUser.isPaid, false);
  assert.equal(freeUser.startDateLabel, '–');
  assert.equal(freeUser.endDateLabel, '–');
  assert.equal(freeUser.statusLabel, 'Free Tier');
});
