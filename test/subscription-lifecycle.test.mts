import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSubscriptionLifecycleRow,
  filterLifecycleRows,
} from '../src/lib/subscription-lifecycle.ts';

test('buildSubscriptionLifecycleRow derives active mandate, prorated upgrade, cancellation, and Master Sales parity', () => {
  const now = new Date('2026-12-07T07:00:00Z');
  const masterIds = new Set(['sub-ev1', 'sub-ev2', 'sub-ev3']);
  const invoiceMap = new Map<string, string | null>([
    ['sub-ev1', 'OTT/26-27/00101'],
    ['sub-ev2', 'OTT/26-27/00102'],
    ['sub-ev3', null],
  ]);

  const upgradeRow = buildSubscriptionLifecycleRow({
    eventId: 'ev1',
    eventType: 'PLAN_UPGRADE',
    sourceId: 'GOLD -> PLATINUM',
    createdAt: new Date('2026-11-01T10:00:00Z'),
    meta: {
      from: 'GOLD',
      to: 'PLATINUM',
      interval: 'YEARLY',
      subscriptionId: 'sub_RzpUpgrade123',
      amount: 390,
      prorated: true,
      prorationCredit: 100,
      startDate: '2026-11-01T10:00:00Z',
      endDate: '2027-11-01T10:00:00Z',
      nextRenewalDate: '2027-11-01T10:00:00Z',
      autoRenew: true,
    },
    user: { id: 'usr_1', name: 'Asha', email: 'asha@example.com', plan: 'PLATINUM' },
    masterSalesIds: masterIds,
    masterInvoiceById: invoiceMap,
    now,
  });

  assert.equal(upgradeRow.planStatus, 'ACTIVE');
  assert.equal(upgradeRow.autoRenewStatus, 'ENABLED');
  assert.equal(upgradeRow.proratedAmount, 390);
  assert.equal(upgradeRow.prorationCredit, 100);
  assert.equal(upgradeRow.nextRenewalDate, '2027-11-01T10:00:00.000Z');
  assert.equal(upgradeRow.inMasterSalesReport, true);
  assert.equal(upgradeRow.invoiceNumber, 'OTT/26-27/00101');

  const renewalRow = buildSubscriptionLifecycleRow({
    eventId: 'ev2',
    eventType: 'AUTO_RENEWAL',
    sourceId: 'PLATINUM',
    createdAt: new Date('2026-12-01T10:00:00Z'),
    meta: {
      plan: 'PLATINUM',
      interval: 'MONTHLY',
      subscriptionId: 'sub_RzpUpgrade123',
      amount: 49,
    },
    user: { id: 'usr_1', name: 'Asha', email: 'asha@example.com', plan: 'PLATINUM' },
    masterSalesIds: masterIds,
    masterInvoiceById: invoiceMap,
    now,
  });

  assert.equal(renewalRow.planStatus, 'ACTIVE');
  assert.equal(renewalRow.autoRenewStatus, 'ENABLED');
  assert.equal(renewalRow.billedAmount, 49);
  assert.equal(renewalRow.inMasterSalesReport, true);

  const cancelledRow = buildSubscriptionLifecycleRow({
    eventId: 'ev3',
    eventType: 'SUBSCRIPTION_CANCELLED',
    sourceId: 'GOLD -> FREE',
    createdAt: new Date('2026-12-05T10:00:00Z'),
    meta: {
      previousPlan: 'GOLD',
      subscriptionId: 'sub_RzpOld999',
      reason: 'User cancelled',
    },
    user: { id: 'usr_2', name: 'Vikram', email: 'vikram@example.com', plan: 'FREE' },
    masterSalesIds: masterIds,
    masterInvoiceById: invoiceMap,
    now,
  });

  assert.equal(cancelledRow.planStatus, 'CANCELLED');
  assert.equal(cancelledRow.autoRenewStatus, 'CANCELLED');
  assert.equal(cancelledRow.nextRenewalDate, null);
  assert.equal(cancelledRow.inMasterSalesReport, true);

  const all = [upgradeRow, renewalRow, cancelledRow];
  assert.equal(filterLifecycleRows(all, { status: 'ACTIVE' }).length, 2);
  assert.equal(filterLifecycleRows(all, { autoRenew: 'CANCELLED' }).length, 1);
  assert.equal(filterLifecycleRows(all, { q: 'vikram CANCELLED' }).length, 1);
});
