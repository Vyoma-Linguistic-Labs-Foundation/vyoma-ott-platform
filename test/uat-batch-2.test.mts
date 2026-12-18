import test from 'node:test';
import assert from 'node:assert/strict';
import { tierBadge, tierKind, TIER_ICON } from '../src/lib/tier-badge.ts';
import { composePhoneNumber, COUNTRY_DIAL_CODES } from '../src/lib/country-codes.ts';
import { validatePhone } from '../src/lib/phoneValidation.ts';
import { isPlaceholderPhone, resolveSupportPhone, formatPhoneForDisplay, SUPPORT_PHONE } from '../src/lib/contact.ts';
import { RATING, countsTowardLikeTotal, countsAsLike } from '../src/lib/ratings.ts';

test('plan badges use one icon per plan everywhere (UAT9)', () => {
  assert.equal(tierBadge('PLATINUM_YEARLY').icon, '💎');
  assert.equal(tierBadge('GOLD_MONTHLY').icon, '👑');
  assert.equal(tierBadge('FREE').icon, '🔓');
  assert.equal(tierBadge('PLATINUM').label, 'PLATINUM');
  assert.equal(tierBadge('GOLD_YEARLY').label, 'GOLD YEARLY');
  assert.equal(tierKind('paid'), 'PAID');
  assert.equal(TIER_ICON.GOLD, tierBadge('GOLD').icon);
});

test('registration joins the chosen country code and the number (UAT16)', () => {
  assert.equal(composePhoneNumber('+91', '98450 12345'), '+919845012345');
  assert.equal(composePhoneNumber('+44', '07700 900123'), '+447700900123');
  assert.equal(composePhoneNumber('+91', '+1 415 555 0101'), '+1 415 555 0101');
  assert.equal(composePhoneNumber('+91', '   '), '');
  assert.equal(validatePhone(composePhoneNumber('+91', '9845012345')).isValid, true);
  assert.equal(validatePhone(composePhoneNumber('+91', '1234567890')).isValid, false);
  assert.equal(COUNTRY_DIAL_CODES[0].iso, 'IN');
  assert.equal(new Set(COUNTRY_DIAL_CODES.map(c => c.iso)).size, COUNTRY_DIAL_CODES.length);
});

test('Help page never shows a sample number and formats the real one (UAT15)', () => {
  assert.equal(isPlaceholderPhone('+919876543210'), true);
  assert.equal(isPlaceholderPhone('+918023141354'), false);
  assert.equal(resolveSupportPhone('+91 98765 43210'), SUPPORT_PHONE);
  assert.equal(resolveSupportPhone(''), SUPPORT_PHONE);
  assert.equal(resolveSupportPhone('+91 98450 12345'), '+919845012345');
  // the one support number; the old landline still saved in settings shows the current number
  assert.equal(SUPPORT_PHONE, '+919480865623');
  assert.equal(resolveSupportPhone('+91 80231 41354'), SUPPORT_PHONE);
  assert.equal(formatPhoneForDisplay(SUPPORT_PHONE), '+91 94808 65623');
  assert.equal(formatPhoneForDisplay('+918023141354'), '+91 80231 41354');
  assert.equal(formatPhoneForDisplay('+919845012345'), '+91 98450 12345');
});

test('Favorite does not add to the like count (UAT40)', () => {
  assert.equal(countsTowardLikeTotal(RATING.LIKE), true);
  assert.equal(countsTowardLikeTotal(RATING.LOVE), false);
  assert.equal(countsTowardLikeTotal(RATING.DISLIKE), false);
  assert.equal(countsAsLike(RATING.LOVE), true); // still counts as "liked" for Liked lists
});

test('"Newly Added" ribbon only on recently added, flagged courses (UAT55)', async () => {
  const { showNewRibbon, NEW_RIBBON_DAYS } = await import('../src/lib/new-ribbon.ts');
  const now = new Date('2026-12-17T00:00:00Z');
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();
  assert.equal(showNewRibbon({ showRibbon: true, createdAt: daysAgo(5) }, now), true);
  assert.equal(showNewRibbon({ showRibbon: true, createdAt: daysAgo(NEW_RIBBON_DAYS + 1) }, now), false);
  assert.equal(showNewRibbon({ showRibbon: true, createdAt: '2023-06-01' }, now), false);
  assert.equal(showNewRibbon({ showRibbon: false, createdAt: daysAgo(1) }, now), false);
  assert.equal(showNewRibbon({ showRibbon: true, createdAt: null }, now), false);
});
