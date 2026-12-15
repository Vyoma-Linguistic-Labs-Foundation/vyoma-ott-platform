import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PUBLIC_PLANS,
  filterPublicGiftPlans,
  getGiftPlanMonths,
  isPublicMembershipPlan,
  isTestingOrInternalPlanName,
} from '../src/lib/public-plans.ts';

test('isTestingOrInternalPlanName catches QA, QA PLAN, TEST, SANDBOX, FREE and blank names', () => {
  assert.equal(isTestingOrInternalPlanName('QA'), true);
  assert.equal(isTestingOrInternalPlanName('QA PLAN'), true);
  assert.equal(isTestingOrInternalPlanName('TEST_GOLD'), true);
  assert.equal(isTestingOrInternalPlanName('Staging Plan'), true);
  assert.equal(isTestingOrInternalPlanName('FREE'), true);
  assert.equal(isTestingOrInternalPlanName(''), true);
  assert.equal(isTestingOrInternalPlanName('GOLD'), false);
  assert.equal(isTestingOrInternalPlanName('PLATINUM'), false);
});

test('filterPublicGiftPlans excludes QA/test/quarterly plans and keeps official GOLD & PLATINUM options', () => {
  const dbPlans = [
    { id: '1', name: 'PLATINUM', interval: 'YEARLY', priceINR: 499, priceUSD: 50 },
    { id: '2', name: 'GOLD', interval: 'YEARLY', priceINR: 399, priceUSD: 25 },
    { id: '3', name: 'QA', interval: 'MONTHLY', priceINR: 100, priceUSD: 2 },
    { id: '4', name: 'QA PLAN', interval: 'QUARTERLY', priceINR: 50, priceUSD: 1 },
    { id: '5', name: 'PLATINUM', interval: 'MONTHLY', priceINR: 49, priceUSD: 5 },
    { id: '6', name: 'GOLD', interval: 'MONTHLY', priceINR: 39, priceUSD: 3 },
    { id: '7', name: 'CUSTOM_TEST', interval: 'MONTHLY', priceINR: 1, priceUSD: 1 },
    { id: '8', name: 'FREE', interval: 'YEARLY', priceINR: 0, priceUSD: 0 },
  ];

  const filtered = filterPublicGiftPlans(dbPlans);
  assert.deepEqual(
    filtered.map((p) => `${p.name}_${p.interval}`),
    ['PLATINUM_YEARLY', 'GOLD_YEARLY', 'PLATINUM_MONTHLY', 'GOLD_MONTHLY']
  );
  assert.equal(DEFAULT_PUBLIC_PLANS.length, 4);
  assert.equal(isPublicMembershipPlan({ name: 'QA', interval: 'MONTHLY' }), false);
  assert.equal(isPublicMembershipPlan({ name: 'QA PLAN', interval: 'QUARTERLY' }), false);
  assert.equal(isPublicMembershipPlan({ name: 'GOLD', interval: 'QUARTERLY' }), false);
  assert.equal(isPublicMembershipPlan({ name: 'PLATINUM', interval: 'YEARLY' }), true);
  assert.equal(getGiftPlanMonths('YEARLY'), 12);
  assert.equal(getGiftPlanMonths('QUARTERLY'), 3);
  assert.equal(getGiftPlanMonths('MONTHLY'), 1);
});
