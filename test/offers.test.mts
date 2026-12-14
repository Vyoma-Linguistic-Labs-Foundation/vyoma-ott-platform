import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkOffer,
  discountedPrice,
  bestAutomaticOffer,
  validateOfferSettings,
  normalizeOfferCode,
  describeOfferDiscount,
  type OfferRules,
  type OfferContext,
} from '../src/lib/offers.ts';

const base: OfferRules = {
  id: 'o1', name: 'Test', code: 'SAVE10', razorpayOfferId: 'offer_abc', discountType: 'PERCENT', discountValue: 10,
  cycles: 3, plans: '', eligibility: 'ALL', startsAt: null, endsAt: null, maxRedemptions: null, perUserLimit: 1, active: true,
};
const ctx: OfferContext = {
  planName: 'GOLD', interval: 'MONTHLY', currency: 'INR', isUpgrade: false, isFreeUser: true, isNewCustomer: true,
  totalRedemptions: 0, userRedemptions: 0, now: new Date('2026-12-14T10:00:00Z'),
};

test('percentage and flat discounts', () => {
  assert.equal(discountedPrice({ discountType: 'PERCENT', discountValue: 10 }, 490), 441);
  assert.equal(discountedPrice({ discountType: 'FLAT', discountValue: 100 }, 490), 390);
  assert.equal(discountedPrice({ discountType: 'FLAT', discountValue: 999 }, 49), 0);
});

test('a valid offer gives the discounted first payments', () => {
  const r = checkOffer(base, ctx, 49);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.listPrice, 49);
    assert.equal(r.discountedPrice, 44.1);
  }
});

test('offers are refused for upgrades, USD and switched-off offers', () => {
  assert.equal(checkOffer(base, { ...ctx, isUpgrade: true }, 49).ok, false);
  assert.equal(checkOffer(base, { ...ctx, currency: 'USD' }, 5).ok, false);
  assert.equal(checkOffer({ ...base, active: false }, ctx, 49).ok, false);
});

test('dates: not started, ended, in window', () => {
  assert.equal(checkOffer({ ...base, startsAt: '2026-12-15T00:00:00Z' }, ctx, 49).ok, false);
  assert.equal(checkOffer({ ...base, endsAt: '2026-12-13T00:00:00Z' }, ctx, 49).ok, false);
  assert.equal(checkOffer({ ...base, startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-31T00:00:00Z' }, ctx, 49).ok, true);
});

test('plan restriction', () => {
  const offer = { ...base, plans: 'PLATINUM_YEARLY,GOLD_YEARLY' };
  assert.equal(checkOffer(offer, ctx, 49).ok, false);
  assert.equal(checkOffer(offer, { ...ctx, interval: 'YEARLY' }, 390).ok, true);
});

test('eligibility: first-time and free members', () => {
  assert.equal(checkOffer({ ...base, eligibility: 'NEW' }, { ...ctx, isNewCustomer: false }, 49).ok, false);
  assert.equal(checkOffer({ ...base, eligibility: 'FREE' }, { ...ctx, isFreeUser: false }, 49).ok, false);
  assert.equal(checkOffer({ ...base, eligibility: 'NEW' }, ctx, 49).ok, true);
});

test('usage limits', () => {
  assert.equal(checkOffer({ ...base, maxRedemptions: 100 }, { ...ctx, totalRedemptions: 100 }, 49).ok, false);
  assert.equal(checkOffer(base, { ...ctx, userRedemptions: 1 }, 49).ok, false);
  assert.equal(checkOffer({ ...base, perUserLimit: 2 }, { ...ctx, userRedemptions: 1 }, 49).ok, true);
});

test('refuses a discount that leaves Razorpay less than its minimum charge', () => {
  assert.equal(checkOffer({ ...base, discountType: 'FLAT', discountValue: 48 }, ctx, 49).ok, false);
});

test('best automatic offer ignores coded offers and picks the lowest price', () => {
  const offers: OfferRules[] = [
    { ...base, id: 'a', code: null, discountValue: 10 },
    { ...base, id: 'b', code: null, discountValue: 20 },
    { ...base, id: 'c', code: 'BIG', discountValue: 50 },
  ];
  const best = bestAutomaticOffer(offers, () => ctx, 100);
  assert.equal(best?.offer.id, 'b');
  assert.equal(best?.check.discountedPrice, 80);
  assert.equal(bestAutomaticOffer([{ ...base, code: null, active: false }], () => ctx, 100), null);
});

test('admin form validation', () => {
  const good = { name: 'Diwali', code: 'DIWALI20', razorpayOfferId: 'offer_Abc123', discountType: 'PERCENT', discountValue: 20, cycles: 3, plans: ['GOLD_MONTHLY'], eligibility: 'ALL', perUserLimit: 1 };
  assert.deepEqual(validateOfferSettings(good), {});
  const bad = validateOfferSettings({ ...good, name: ' ', code: 'has space', razorpayOfferId: 'abc', discountValue: 100, cycles: 0, plans: ['SILVER_MONTHLY'], perUserLimit: 0,
    startsAt: new Date('2026-12-20'), endsAt: new Date('2026-12-10'), maxRedemptions: 0 });
  assert.deepEqual(Object.keys(bad).sort(), ['code', 'cycles', 'discountValue', 'endsAt', 'maxRedemptions', 'name', 'perUserLimit', 'plans', 'razorpayOfferId'].sort());
});

test('code normalisation and description', () => {
  assert.equal(normalizeOfferCode('  diwali 20 '), 'DIWALI20');
  assert.equal(describeOfferDiscount({ discountType: 'PERCENT', discountValue: 10, cycles: 3 }, 'month'), '10% off your first 3 months');
  assert.equal(describeOfferDiscount({ discountType: 'FLAT', discountValue: 50, cycles: 1 }, 'year'), '₹50 off your first year');
});
