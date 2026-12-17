// Voucher redemption rules (src/lib/voucher-grant.ts).  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVoucherGrant,
  addVoucherDuration,
  voucherDurationLabel,
  voucherState,
  isGiftVoucherCode,
  formatVoucherExpiry,
  buildVoucherAutoRenewNotice,
} from '../src/lib/voucher-grant.ts';

const now = new Date('2026-12-14T00:00:00Z');
const day = (n: number) => new Date(now.getTime() + n * 86400000);
const prices = { GOLD: 399, PLATINUM: 499 };
const free = { plan: 'FREE', planInterval: null, planStartedAt: null, planExpiresAt: null };

test('free member gets the voucher plan for its real duration', () => {
  const g = computeVoucherGrant(free, { plan: 'GOLD', months: 12 }, prices, now);
  assert.equal(g.plan, 'GOLD');
  assert.equal(g.planInterval, 'YEARLY');
  assert.equal(g.planExpiresAt.toISOString(), '2027-12-14T00:00:00.000Z'); // a real year, not 360 days
  assert.equal(g.durationLabel, '1 Year');
  const x = computeVoucherGrant(free, { plan: 'PLATINUM', months: 0, days: 15 }, prices, now);
  assert.equal(x.plan, 'PLATINUM');
  assert.equal(x.planExpiresAt.toISOString(), day(15).toISOString());
});

test('15-day Platinum code no longer gives a yearly Gold member months of Platinum', () => {
  const started = new Date('2026-10-14T00:00:00Z');
  const gold = { plan: 'GOLD', planInterval: 'YEARLY', planStartedAt: started, planExpiresAt: day(300) };
  const g = computeVoucherGrant(gold, { plan: 'PLATINUM', months: 0, days: 15 }, prices, now);
  assert.equal(g.plan, 'GOLD');                          // stays Gold
  assert.equal(g.planInterval, 'YEARLY');                // yearly access kept
  assert.equal(g.planStartedAt.toISOString(), started.toISOString()); // start date not reset
  assert.equal(g.addedDays, 19);                         // 15 × 499/399 ≈ 19 days of Gold
  assert.equal(g.planExpiresAt.toISOString(), day(319).toISOString());
  assert.match(g.note || '', /same value/);
});

test('Gold code for a Platinum member adds equal-value Platinum time, not a Platinum year', () => {
  const plat = { plan: 'PLATINUM', planInterval: 'YEARLY', planStartedAt: now, planExpiresAt: day(100) };
  const g = computeVoucherGrant(plat, { plan: 'GOLD', months: 12 }, prices, now);
  assert.equal(g.plan, 'PLATINUM');
  assert.equal(g.addedDays, Math.round(365 * 399 / 499)); // 292
});

test('same plan just extends from the current end date', () => {
  const gold = { plan: 'GOLD', planInterval: 'MONTHLY', planStartedAt: now, planExpiresAt: day(10) };
  const g = computeVoucherGrant(gold, { plan: 'GOLD', months: 1 }, prices, now);
  assert.equal(g.planExpiresAt.toISOString(), '2027-01-24T00:00:00.000Z');
  assert.equal(g.planInterval, 'MONTHLY');
});

test('expired plan counts as free', () => {
  const old = { plan: 'GOLD', planInterval: 'YEARLY', planStartedAt: day(-400), planExpiresAt: day(-1) };
  assert.equal(computeVoucherGrant(old, { plan: 'PLATINUM', months: 1 }, prices, now).plan, 'PLATINUM');
});

test('calendar months clamp to the end of short months', () => {
  assert.equal(addVoucherDuration(new Date('2027-01-31T00:00:00Z'), { plan: 'GOLD', months: 1 }).toISOString(), '2027-02-28T00:00:00.000Z');
  assert.equal(voucherDurationLabel({ plan: 'GOLD', months: 0 }), '15 Days'); // legacy XP code
  assert.equal(voucherDurationLabel({ plan: 'GOLD', months: 3 }), '3 Months');
});

test('voucher state: used, disabled, expired, active', () => {
  assert.equal(voucherState({ isUsed: true, disabled: true }), 'USED');
  assert.equal(voucherState({ isUsed: false, disabled: true }), 'DISABLED');
  assert.equal(voucherState({ isUsed: false, expiresAt: day(-1) }, now), 'EXPIRED');
  assert.equal(voucherState({ isUsed: false, expiresAt: day(1) }, now), 'ACTIVE');
});

test('isGiftVoucherCode and buildVoucherAutoRenewNotice detect gift keys and format Auto-Renew notices clearly', () => {
  assert.equal(isGiftVoucherCode('gift-vyom-ab12-cd34'), true);
  assert.equal(isGiftVoucherCode('  GIFT-1234 '), true);
  assert.equal(isGiftVoucherCode('DIWALI20'), false);
  assert.equal(isGiftVoucherCode(''), false);

  const formatted = formatVoucherExpiry('2027-12-14T12:00:00.000Z');
  assert.ok(formatted && formatted.includes('2027'));

  const withDate = buildVoucherAutoRenewNotice('2027-12-14T12:00:00.000Z');
  assert.match(withDate, /Auto-renew is active/i);
  assert.match(withDate, /2027/);
  assert.match(withDate, /Razorpay recurring mandate/i);

  const withoutDate = buildVoucherAutoRenewNotice(null);
  assert.match(withoutDate, /Auto-renew is active/i);
  assert.match(withoutDate, /Profile/i);
});
