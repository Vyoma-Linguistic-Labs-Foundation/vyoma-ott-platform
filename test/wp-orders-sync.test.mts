import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWpTelemetryEventRow,
  inferWpOrderProductDetails,
  parseWpDateIst,
} from '../src/lib/wp-orders-transform.ts';
import {
  findGstState,
  getIndianFinancialYear,
  isValidIndianGstin,
  normalizeGstin,
  resolvePlaceOfSupply,
} from '../src/lib/invoice.ts';
import { computeForexFromConversion } from '../src/lib/forex.ts';

test('parseWpDateIst parses WP IST datetime strings accurately', () => {
  const d = parseWpDateIst('2026-08-06 18:28:44');
  assert.equal(d.toISOString(), '2026-08-06T12:58:44.000Z');
});

test('inferWpOrderProductDetails infers plan, interval, and name for itemless WooCommerce orders', () => {
  assert.deepEqual(inferWpOrderProductDetails({ ID: 36977 }, 39, 'INR'), {
    plan: 'GOLD',
    interval: 'MONTHLY',
    productName: 'Vyoma GOLD Plan (MONTHLY) [WP-36977]',
  });
  assert.deepEqual(inferWpOrderProductDetails({ ID: 67000 }, 490, 'INR'), {
    plan: 'PLATINUM',
    interval: 'YEARLY',
    productName: 'Vyoma PLATINUM Plan (YEARLY) [WP-67000]',
  });
  assert.deepEqual(
    inferWpOrderProductDetails({ ID: 63356, items: [{ name: 'Platinum Monthly', total: '49' }] }, 49, 'INR'),
    {
      plan: 'PLATINUM',
      interval: 'MONTHLY',
      productName: 'Platinum Monthly',
    }
  );
});

test('buildWpTelemetryEventRow creates balanced TelemetryEvent metadata with invoice sequence and PoS', () => {
  let seq = 41;
  const row = buildWpTelemetryEventRow(
    {
      ID: 63863,
      status: 'completed',
      currency: 'INR',
      total: '100',
      billing_email: 'TestUser@Example.com',
      billing_state: 'MH',
      billing_country: 'IN',
      date_created: '2026-08-24 20:20:42',
      items: [{ name: 'Platinum Annual', total: '100' }],
    },
    null,
    (fy) => `OTT/${fy}/${String(++seq).padStart(5, '0')}`,
    {
      findGstState,
      getIndianFinancialYear,
      isValidIndianGstin,
      normalizeGstin,
      resolvePlaceOfSupply,
      computeForexFromConversion,
    }
  );

  assert.equal(row.id, 'wp-ord-63863');
  assert.equal(row.eventType, 'PLAN_UPGRADE');
  assert.equal(row.sourceId, '63863');
  const meta = JSON.parse(row.metadata);
  assert.equal(meta.invoiceNumber, 'OTT/26-27/00042');
  assert.equal(meta.orderId, 'WP-63863');
  assert.equal(meta.paymentStatus, 'PAID');
  assert.equal(meta.stateCode, '27');
  assert.equal(meta.placeOfSupply, 'Maharashtra (27)');
  assert.equal(meta.inrAmount, 100);
});
