import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFxLookupKey,
  computeForexFromConversion,
  normalizeCountryCode,
  resolveTaxCountryLabel,
} from '../src/lib/forex.ts';

test('computeForexFromConversion derives exact exchange rate and INR from Razorpay base_amount', () => {
  // User abroad (US) paid $50 USD, Razorpay settled INR 4285.00 (428500 paise)
  const fx = computeForexFromConversion({
    currency: 'USD',
    majorAmount: 50,
    baseAmountSubunits: 428500,
    baseCurrency: 'INR',
    country: 'US',
  });

  assert.equal(fx.currency, 'USD');
  assert.equal(fx.amountForeign, 50);
  assert.equal(fx.inrAmount, 4285);
  assert.equal(fx.exchangeRate, 85.7);
  assert.equal(fx.fxSource, 'RAZORPAY_BASE_AMOUNT');
  assert.equal(fx.customerCountry, 'US');
  assert.equal(fx.isOverseasZeroRated, true);
  assert.equal(fx.taxCountry, 'US (Export Zero-Rated 0% GST)');
});

test('computeForexFromConversion handles domestic INR cleanly', () => {
  const fx = computeForexFromConversion({
    currency: 'INR',
    majorAmount: 490,
    country: 'IN',
  });

  assert.equal(fx.currency, 'INR');
  assert.equal(fx.amountForeign, 0);
  assert.equal(fx.exchangeRate, 1);
  assert.equal(fx.inrAmount, 490);
  assert.equal(fx.isOverseasZeroRated, false);
  assert.equal(fx.taxCountry, 'India (GST 18%)');
});

test('normalizeCountryCode and resolveTaxCountryLabel distinguish domestic vs overseas exports', () => {
  assert.equal(normalizeCountryCode('india'), 'IN');
  assert.equal(normalizeCountryCode('sg'), 'SG');
  assert.equal(resolveTaxCountryLabel('IN'), 'India (GST 18%)');
  assert.equal(resolveTaxCountryLabel('GB'), 'GB (Export Zero-Rated 0% GST)');
  assert.equal(buildFxLookupKey('usd', '2026-08-10T15:22:42.000Z', 'daily'), 'USD_DAY_2026-08-10');
  assert.equal(buildFxLookupKey('eur', '2026-08-10T15:22:42.000Z', 'monthly'), 'EUR_MONTH_2026-08');
});
