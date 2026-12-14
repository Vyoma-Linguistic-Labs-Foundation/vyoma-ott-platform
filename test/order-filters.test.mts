import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYearMonthCalendarSummary,
  filterMasterSalesOrders,
  matchesFinanceSearch,
  paginateList,
  summarizeFilteredMasterOrders,
} from '../src/lib/order-filters.ts';
import type { UnifiedOrderRow } from '../src/lib/financial-ledger.ts';

function mockRow(overrides: Partial<UnifiedOrderRow>): UnifiedOrderRow {
  return {
    id: 'ord_1',
    invoiceNumber: 'OTT/26-27/00001',
    invoiceType: 'B2C',
    type: 'SUBSCRIPTION',
    financialYear: '26-27',
    productName: 'Vyoma Platinum Plan',
    customerId: 'u_1',
    customerCountry: 'IN',
    currency: 'INR',
    amountBilledForeign: 0,
    exchangeRateApplied: 1,
    inrEquivalentAmount: 490,
    fxSource: 'DOMESTIC_INR',
    taxCountryApplied: 'India (GST 18%)',
    isOverseas: false,
    isIntraState: true,
    zeroRatedGstVerified: true,
    basePrice: 415.25,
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
    paymentMethod: 'LEGACY_WP',
    gatewayFee: 0,
    gatewayTax: 0,
    gatewayTotalFees: 0,
    createdAt: new Date('2026-08-06T12:00:00Z'),
    user: { id: 'u_1', name: 'Rama', email: 'rama@example.com' },
    hsnCode: '998439',
    billingState: 'Karnataka (29)',
    placeOfSupply: 'Karnataka (29)',
    placeOfSupplyState: 'Karnataka (29)',
    stateCode: '29',
    customerGstin: null,
    billingAddress: 'Bengaluru',
    razorpayOrderId: 'WP-36963',
    razorpayPaymentId: 'WP-36963',
    ...overrides,
  };
}

test('filterMasterSalesOrders filters cleanly by Month, Full Year, FY, Custom Range, Status, and Search', () => {
  const sample: UnifiedOrderRow[] = [
    mockRow({ id: 'jan_fy25', financialYear: '25-26', createdAt: new Date('2026-01-29T06:29:35Z'), amount: 50, inrEquivalentAmount: 4596, currency: 'USD' }),
    mockRow({ id: 'aug_paid', financialYear: '26-27', createdAt: new Date('2026-08-06T12:40:00Z'), amount: 490, inrEquivalentAmount: 490 }),
    mockRow({ id: 'aug_cancel', financialYear: '26-27', createdAt: new Date('2026-08-10T10:00:00Z'), amount: 0, inrEquivalentAmount: 0, paymentStatus: 'CANCELLED', razorpayOrderId: 'WP-35951' }),
    mockRow({ id: 'dec_2025', financialYear: '25-26', createdAt: new Date('2025-12-15T10:00:00Z'), amount: 390, inrEquivalentAmount: 390 }),
  ];

  assert.equal(filterMasterSalesOrders(sample, { view: 'MONTH', month: '2026-08' }).length, 2);
  assert.equal(filterMasterSalesOrders(sample, { view: 'YEAR', year: '2026' }).length, 3);
  assert.equal(filterMasterSalesOrders(sample, { view: 'FY', fy: '25-26' }).length, 2);
  assert.equal(filterMasterSalesOrders(sample, { view: 'RANGE', startDate: '2026-08-01', endDate: '2026-08-08' }).length, 1);
  assert.equal(filterMasterSalesOrders(sample, { q: 'WP-35951' })[0].id, 'aug_cancel');
  assert.equal(filterMasterSalesOrders(sample, { status: 'PAID' }).length, 3);
  assert.equal(filterMasterSalesOrders(sample, { q: 'Bengaluru PAID USD' }).length, 1);
  assert.equal(matchesFinanceSearch(['OTT/26-27/00218', 'Kerala (32)', 'IGST'], 'kerala igst'), true);
});

test('buildYearMonthCalendarSummary & summarizeFilteredMasterOrders compute exact 12-month buckets', () => {
  const sample: UnifiedOrderRow[] = [
    mockRow({ id: '1', createdAt: new Date('2026-01-29T10:00:00Z'), inrEquivalentAmount: 1000 }),
    mockRow({ id: '2', createdAt: new Date('2026-08-06T10:00:00Z'), inrEquivalentAmount: 490 }),
    mockRow({ id: '3', createdAt: new Date('2026-08-07T10:00:00Z'), inrEquivalentAmount: 0, paymentStatus: 'CANCELLED' }),
  ];

  const cal = buildYearMonthCalendarSummary(sample, '2026');
  assert.equal(cal.totalOrders, 3);
  assert.equal(cal.paidOrders, 2);
  assert.equal(cal.inrCollected, 1490);
  assert.equal(cal.months[0].totalOrders, 1);
  assert.equal(cal.months[7].totalOrders, 2);
  assert.equal(cal.months[7].paidOrders, 1);
  assert.equal(cal.months[7].cancelledOrders, 1);

  const summary = summarizeFilteredMasterOrders(sample);
  assert.equal(summary.balancedCount, 3);
  assert.equal(summary.unbalancedCount, 0);
  assert.equal(summary.cancelledCount, 1);
});

test('paginateList slices safely across bounds', () => {
  const arr = Array.from({ length: 250 }, (_, i) => i + 1);
  const p2 = paginateList(arr, 2, 100);
  assert.equal(p2.currentPage, 2);
  assert.equal(p2.totalPages, 3);
  assert.equal(p2.startIndex, 101);
  assert.equal(p2.endIndex, 200);
  assert.equal(p2.pageItems.length, 100);
});
