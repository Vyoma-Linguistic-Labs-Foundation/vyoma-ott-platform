// Access rules (src/lib/access.ts). Run: npm test  (Node 22+, no extra dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasAccess, hasEpisodeAccess, resolveWatchGateState, buildWatchAuthHref, effectiveInterval, getPlanCycleSummary } from '../src/lib/access.ts';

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

test('getPlanCycleSummary computes exact start date, end date, and remaining days', () => {
  const fixedNow = new Date('2026-12-11T12:00:00.000Z');
  const freeSummary = getPlanCycleSummary({ plan: 'FREE' }, fixedNow);
  assert.equal(freeSummary.isPaid, false);
  assert.equal(freeSummary.remainingDays, 0);
  assert.equal(freeSummary.startedAt, null);
  assert.equal(freeSummary.expiresAt, null);

  const yearlyActive = getPlanCycleSummary(
    {
      plan: 'PLATINUM',
      planInterval: 'YEARLY',
      planStartedAt: '2026-08-06T06:59:55.000Z',
      planExpiresAt: '2027-08-06T06:59:55.000Z',
    },
    fixedNow
  );
  assert.equal(yearlyActive.isPaid, true);
  assert.equal(yearlyActive.expired, false);
  assert.equal(yearlyActive.remainingDays, 238);
  assert.equal(yearlyActive.startedAt?.toISOString(), '2026-08-06T06:59:55.000Z');
  assert.equal(yearlyActive.expiresAt?.toISOString(), '2027-08-06T06:59:55.000Z');

  const monthlyFallback = getPlanCycleSummary(
    {
      plan: 'GOLD',
      planInterval: 'MONTHLY',
      planStartedAt: '2026-11-18T12:00:00.000Z',
      planExpiresAt: null,
    },
    fixedNow
  );
  assert.equal(monthlyFallback.isPaid, true);
  assert.equal(monthlyFallback.expired, false);
  assert.equal(monthlyFallback.expiresAt?.toISOString(), '2026-12-18T12:00:00.000Z');
  assert.equal(monthlyFallback.remainingDays, 7);

  const expiredUser = getPlanCycleSummary(
    {
      plan: 'GOLD',
      planInterval: 'MONTHLY',
      planStartedAt: '2026-10-01T12:00:00.000Z',
      planExpiresAt: '2026-10-31T12:00:00.000Z',
    },
    fixedNow
  );
  assert.equal(expiredUser.isPaid, true);
  assert.equal(expiredUser.expired, true);
  assert.equal(expiredUser.remainingDays, 0);
});

test('case-insensitive and trimmed tier checks across FREE, GOLD, and PLATINUM', () => {
  const freeUser = { plan: 'free' };
  const goldUser = { plan: 'gold ', planInterval: 'MONTHLY' };
  const platUser = { plan: 'platinum', planInterval: 'YEARLY' };

  // FREE product open to everyone including FREE users regardless of casing
  assert.equal(hasAccess(freeUser, 'free', 'c1'), true);
  assert.equal(hasAccess(freeUser, ' FREE ', 'c1'), true);
  assert.equal(hasAccess(freeUser, 'gold', 'c1'), false);

  // GOLD unlocks FREE + GOLD (blocked on PLATINUM)
  assert.equal(hasAccess(goldUser, 'FREE', 'c1'), true);
  assert.equal(hasAccess(goldUser, 'GOLD', 'c1'), true);
  assert.equal(hasAccess(goldUser, 'PLATINUM', 'c1'), false);

  // PLATINUM unlocks FREE + GOLD + PLATINUM
  assert.equal(hasAccess(platUser, 'FREE', 'c1'), true);
  assert.equal(hasAccess(platUser, 'GOLD', 'c1'), true);
  assert.equal(hasAccess(platUser, 'PLATINUM', 'c1'), true);
});

test('hasEpisodeAccess: an episode is never more open than its course (UAT41/42)', () => {
  const freeUser = { plan: 'FREE' };
  const goldUser = { plan: 'GOLD', planInterval: 'MONTHLY' };
  const platUser = { plan: 'PLATINUM', planInterval: 'YEARLY' };

  // A FREE episode inside a PLATINUM or GOLD course still needs the course's plan
  assert.equal(hasEpisodeAccess(freeUser, 'PLATINUM', 'FREE', 'c1'), false);
  assert.equal(hasEpisodeAccess(freeUser, 'GOLD', 'FREE', 'c1'), false);
  assert.equal(hasEpisodeAccess(null, 'PLATINUM', 'FREE', 'c1'), false);

  // A GOLD episode inside a PLATINUM course needs Platinum (the course's plan)
  assert.equal(hasEpisodeAccess(freeUser, 'PLATINUM', 'GOLD', 'c1'), false);
  assert.equal(hasEpisodeAccess(goldUser, 'PLATINUM', 'GOLD', 'c1'), false);
  assert.equal(hasEpisodeAccess(platUser, 'PLATINUM', 'GOLD', 'c1'), true);

  // PLATINUM episode is locked for FREE and GOLD, open for PLATINUM
  assert.equal(hasEpisodeAccess(freeUser, 'PLATINUM', 'PLATINUM', 'c1'), false);
  assert.equal(hasEpisodeAccess(goldUser, 'PLATINUM', 'PLATINUM', 'c1'), false);
  assert.equal(hasEpisodeAccess(platUser, 'PLATINUM', 'PLATINUM', 'c1'), true);

  // Missing episode level falls back to course level
  assert.equal(hasEpisodeAccess(freeUser, 'GOLD', null, 'c1'), false);
  assert.equal(hasEpisodeAccess(goldUser, 'GOLD', null, 'c1'), true);
  assert.equal(hasEpisodeAccess(freeUser, 'FREE', '', 'c1'), true);
});

test('resolveWatchGateState enforces login-first for guests, upgrade for lower tiers, and unlocked for Platinum', () => {
  // 1. Logged out on GOLD or PLATINUM course -> asks login, not upgrade
  assert.deepEqual(
    resolveWatchGateState({ isLocked: true, user: null, requiredLevel: 'PLATINUM' }),
    { mode: 'LOGIN_REQUIRED', requiredLevel: 'PLATINUM' }
  );
  assert.deepEqual(
    resolveWatchGateState({ isLocked: true, user: null, requiredLevel: 'GOLD' }),
    { mode: 'LOGIN_REQUIRED', requiredLevel: 'GOLD' }
  );

  // 2. Logged in FREE on GOLD or PLATINUM -> shows upgrade with currentPlan FREE
  assert.deepEqual(
    resolveWatchGateState({ isLocked: true, user: { plan: 'FREE' }, requiredLevel: 'GOLD' }),
    { mode: 'UPGRADE_REQUIRED', requiredLevel: 'GOLD', currentPlan: 'FREE' }
  );
  assert.deepEqual(
    resolveWatchGateState({ isLocked: true, user: { plan: 'FREE' }, requiredLevel: 'PLATINUM' }),
    { mode: 'UPGRADE_REQUIRED', requiredLevel: 'PLATINUM', currentPlan: 'FREE' }
  );

  // 3. Logged in GOLD on PLATINUM -> shows upgrade with currentPlan GOLD; on GOLD -> UNLOCKED
  assert.deepEqual(
    resolveWatchGateState({ isLocked: true, user: { plan: 'GOLD' }, requiredLevel: 'PLATINUM' }),
    { mode: 'UPGRADE_REQUIRED', requiredLevel: 'PLATINUM', currentPlan: 'GOLD' }
  );
  assert.deepEqual(
    resolveWatchGateState({ isLocked: false, user: { plan: 'GOLD' }, requiredLevel: 'GOLD' }),
    { mode: 'UNLOCKED' }
  );

  // 4. Logged in PLATINUM -> always UNLOCKED (shows nothing, product accessible)
  assert.deepEqual(
    resolveWatchGateState({ isLocked: false, user: { plan: 'PLATINUM' }, requiredLevel: 'PLATINUM' }),
    { mode: 'UNLOCKED' }
  );
  assert.equal(
    buildWatchAuthHref('/login', '/watch/srimadbhagavadgita?ep=chapter_1'),
    '/login?redirect=%2Fwatch%2Fsrimadbhagavadgita%3Fep%3Dchapter_1'
  );
});

test('episode lock level: course plan unless the episode is stricter', async () => {
  const { effectiveEpisodeAccessLevel } = await import('../src/lib/access.ts');
  assert.equal(effectiveEpisodeAccessLevel('PLATINUM', 'FREE'), 'PLATINUM');
  assert.equal(effectiveEpisodeAccessLevel('GOLD', 'PLATINUM'), 'PLATINUM');
  assert.equal(effectiveEpisodeAccessLevel('FREE', 'FREE'), 'FREE');
  assert.equal(effectiveEpisodeAccessLevel('FREE', 'GOLD'), 'GOLD');
  assert.equal(effectiveEpisodeAccessLevel('PLATINUM', null), 'PLATINUM');
});
