import test from 'node:test';
import assert from 'node:assert/strict';
import { filterGstReportOrders, summarizeGstOrders } from '../src/lib/gst-report.ts';
import type { UnifiedOrderRow } from '../src/lib/financial-ledger.ts';

function makeOrder(overrides: Partial<UnifiedOrderRow>): UnifiedOrderRow {
  return {
    id: 'ord_1',
    invoiceNumber: 'OTT/26-27/00001',
    invoiceType: 'B2C',
    type: 'COURSE',
    financialYear: '26-27',
    productName: 'Course A',
    customerCountry: 'IN',
    currency: 'INR',
    amountBilledForeign: 0,
    exchangeRateApplied: 1,
    inrEquivalentAmount: 1180,
    fxSource: 'DOMESTIC_INR',
    taxCountryApplied: 'India (GST 18%)',
    isOverseas: false,
    isIntraState: true,
    zeroRatedGstVerified: true,
    basePrice: 1000,
    discountAmount: 0,
    taxableAmount: 1000,
    taxableValueInr: 1000,
    cgstRate: 9,
    cgstAmount: 90,
    sgstRate: 9,
    sgstAmount: 90,
    igstRate: 0,
    igstAmount: 0,
    cgstAmountInr: 90,
    sgstAmountInr: 90,
    igstAmountInr: 0,
    totalTaxAmount: 180,
    amount: 1180,
    taxEquationBalanced: true,
    paymentStatus: 'PAID',
    paymentMethod: 'RAZORPAY',
    gatewayFee: 0,
    gatewayTax: 0,
    gatewayTotalFees: 0,
    createdAt: new Date('2026-06-15T10:00:00Z'),
    user: { name: 'Tester', email: 't@example.com' },
    hsnCode: '998439',
    billingState: 'Karnataka (29)',
    placeOfSupply: 'Karnataka (29)',
    placeOfSupplyState: 'Karnataka (29)',
    stateCode: '29',
    customerGstin: null,
    billingAddress: 'Bengaluru',
    razorpayOrderId: null,
    razorpayPaymentId: null,
    ...overrides,
  };
}

test('summarizeGstOrders separates Local CGST+SGST vs Out-of-State IGST vs Overseas Export cleanly', () => {
  const orders: UnifiedOrderRow[] = [
    makeOrder({ id: '1', isIntraState: true }),
    makeOrder({
      id: '2',
      invoiceNumber: 'OTT/26-27/00002',
      invoiceType: 'B2B',
      customerGstin: '27AAECV2657F1Z4',
      billingState: 'Karnataka (29)',
      placeOfSupplyState: 'Maharashtra (27)',
      stateCode: '27',
      isIntraState: false,
      cgstRate: 0,
      cgstAmount: 0,
      sgstRate: 0,
      sgstAmount: 0,
      igstRate: 18,
      igstAmount: 180,
      cgstAmountInr: 0,
      sgstAmountInr: 0,
      igstAmountInr: 180,
    }),
    makeOrder({
      id: '3',
      invoiceNumber: 'OTT/26-27/00003',
      invoiceType: 'EXPORT',
      isOverseas: true,
      isIntraState: false,
      customerCountry: 'US',
      currency: 'USD',
      amountBilledForeign: 50,
      exchangeRateApplied: 85,
      inrEquivalentAmount: 4250,
      taxableAmount: 50,
      taxableValueInr: 4250,
      cgstRate: 0,
      cgstAmount: 0,
      sgstRate: 0,
      sgstAmount: 0,
      igstRate: 0,
      igstAmount: 0,
      cgstAmountInr: 0,
      sgstAmountInr: 0,
      igstAmountInr: 0,
      totalTaxAmount: 0,
      amount: 50,
      billingState: 'Foreign (US)',
      placeOfSupplyState: 'Export Outside India (US) - 96',
      stateCode: '96',
    }),
  ];

  const summary = summarizeGstOrders(orders);
  assert.equal(summary.splitVerified, true);
  assert.equal(summary.localIntra.count, 1);
  assert.equal(summary.localIntra.cgstAmount, 90);
  assert.equal(summary.localIntra.sgstAmount, 90);
  assert.equal(summary.interState.count, 1);
  assert.equal(summary.interState.igstAmount, 180);
  assert.equal(summary.exportZeroRated.count, 1);
  assert.equal(summary.exportZeroRated.totalTax, 0);
  assert.equal(summary.grandTotalCgst, 90);
  assert.equal(summary.grandTotalSgst, 90);
  assert.equal(summary.grandTotalIgst, 180);

  assert.equal(filterGstReportOrders(orders, { supply: 'LOCAL_INTRA' }).length, 1);
  assert.equal(filterGstReportOrders(orders, { supply: 'OUT_OF_STATE_INTER' }).length, 1);
  assert.equal(filterGstReportOrders(orders, { supply: 'B2B' }).length, 1);
  assert.equal(filterGstReportOrders(orders, { q: 'Maharashtra 27AAECV2657F1Z4' }).length, 1);
});
