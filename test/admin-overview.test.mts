import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdminOverviewFinanceSummary } from '../src/lib/admin-overview.ts';
import type { UnifiedOrderRow } from '../src/lib/financial-ledger.ts';

function makeOrder(overrides: Partial<UnifiedOrderRow> & { id: string }): UnifiedOrderRow {
  return {
    invoiceNumber: 'OTT/26-27/00001',
    invoiceType: 'B2C',
    type: 'SUBSCRIPTION',
    financialYear: '2026-27',
    productName: 'Vyoma PLATINUM (YEARLY)',
    customerId: 'u1',
    customerCountry: 'IN',
    currency: 'INR',
    amountBilledForeign: 490,
    exchangeRateApplied: 1,
    inrEquivalentAmount: 490,
    fxSource: 'DOMESTIC_INR',
    taxCountryApplied: 'India (GST 18%)',
    isOverseas: false,
    isIntraState: true,
    zeroRatedGstVerified: false,
    basePrice: 490,
    discountAmount: 0,
    taxableAmount: 415.25,
    taxableValueInr: 415.25,
    cgstRate: 9,
    cgstAmount: 37.37,
    sgstRate: 9,
    sgstAmount: 37.38,
    igstRate: 0,
    igstAmount: 0,
    cgstAmountInr: 37.37,
    sgstAmountInr: 37.38,
    igstAmountInr: 0,
    totalTaxAmount: 74.75,
    amount: 490,
    taxEquationBalanced: true,
    paymentStatus: 'PAID',
    paymentMethod: 'RAZORPAY',
    gatewayFee: 0,
    gatewayTax: 0,
    gatewayTotalFees: 0,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    user: { id: 'u1', name: 'Rama', email: 'rama@example.com' },
    hsnCode: '998439',
    billingState: 'Karnataka',
    placeOfSupply: 'Karnataka (29)',
    placeOfSupplyState: 'Karnataka',
    stateCode: '29',
    customerGstin: null,
    billingAddress: 'Bengaluru',
    razorpayOrderId: 'order_1',
    razorpayPaymentId: 'pay_1',
    ...overrides,
  };
}

test('buildAdminOverviewFinanceSummary aggregates subscription, gift, bundle, and USD orders even with zero individual course purchases', () => {
  const orders: UnifiedOrderRow[] = [
    makeOrder({
      id: 'sub-1',
      type: 'SUBSCRIPTION',
      currency: 'INR',
      amountBilledForeign: 399,
      inrEquivalentAmount: 399,
      createdAt: new Date('2026-12-03T12:00:00.000Z'),
    }),
    makeOrder({
      id: 'gift-1',
      type: 'GIFT',
      productName: 'Gift Membership: GOLD (1M)',
      currency: 'INR',
      amountBilledForeign: 39,
      inrEquivalentAmount: 39,
      createdAt: new Date('2026-12-02T12:00:00.000Z'),
    }),
    makeOrder({
      id: 'sub-usd',
      type: 'SUBSCRIPTION',
      currency: 'USD',
      amountBilledForeign: 10,
      exchangeRateApplied: 85,
      inrEquivalentAmount: 850,
      user: { id: null, name: 'Overseas User', email: 'us@example.com' },
      createdAt: new Date('2026-12-04T12:00:00.000Z'),
    }),
    makeOrder({
      id: 'sub-cancelled',
      type: 'SUBSCRIPTION',
      paymentStatus: 'CANCELLED',
      amountBilledForeign: 100,
      inrEquivalentAmount: 100,
      createdAt: new Date('2026-12-05T12:00:00.000Z'),
    }),
    makeOrder({
      id: 'sub-admin-grant',
      type: 'SUBSCRIPTION',
      paymentStatus: 'PAID',
      amountBilledForeign: 0,
      inrEquivalentAmount: 0,
      createdAt: new Date('2026-12-06T12:00:00.000Z'),
    }),
  ];

  const summary = buildAdminOverviewFinanceSummary(orders, 21, 5);
  assert.equal(summary.totalRevenueInr, 1288); // 399 + 39 + 850 (excludes CANCELLED)
  assert.equal(summary.paidOrdersCount, 4); // 4 PAID orders (excludes CANCELLED)
  assert.equal(summary.cancelledOrdersCount, 1);
  assert.equal(summary.avgRevenuePerUserInr, 61.33); // 1288 / 21 = 61.333...

  // Live Financial Conduit skips ₹0 admin grant & CANCELLED rows when paid revenue transactions exist, sorted newest first
  assert.equal(summary.recentTransactions.length, 3);
  assert.equal(summary.recentTransactions[0].id, 'sub-usd');
  assert.equal(summary.recentTransactions[0].currency, 'USD');
  assert.equal(summary.recentTransactions[0].inrEquivalentAmount, 850);
  assert.equal(summary.recentTransactions[0].userId, null);
  assert.equal(summary.recentTransactions[1].id, 'sub-1');
  assert.equal(summary.recentTransactions[2].id, 'gift-1');
});
