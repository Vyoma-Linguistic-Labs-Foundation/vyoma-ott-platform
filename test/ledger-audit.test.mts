import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLegacyWpOrderRow,
  isTaxEquationBalanced,
  auditAndDedupeLedgerRows,
} from '../src/lib/ledger-audit.ts';
import { computeGstBreakup } from '../src/lib/invoice.ts';

test('isTaxEquationBalanced verifies Taxable + CGST + SGST + IGST === Total Collected', () => {
  const intra = computeGstBreakup({ paidAmount: 490, isIntraState: true, isExport: false });
  assert.equal(
    isTaxEquationBalanced({
      taxableAmount: intra.taxableAmount,
      cgstAmount: intra.cgstAmount,
      sgstAmount: intra.sgstAmount,
      igstAmount: intra.igstAmount,
      amount: intra.totalAmount,
    }),
    true
  );

  const inter = computeGstBreakup({ paidAmount: 399, isIntraState: false, isExport: false });
  assert.equal(
    isTaxEquationBalanced({
      taxableAmount: inter.taxableAmount,
      cgstAmount: inter.cgstAmount,
      sgstAmount: inter.sgstAmount,
      igstAmount: inter.igstAmount,
      amount: inter.totalAmount,
    }),
    true
  );

  assert.equal(
    isTaxEquationBalanced({
      taxableAmount: 100,
      cgstAmount: 9,
      sgstAmount: 9,
      igstAmount: 0,
      amount: 120,
    }),
    false
  );
});

test('auditAndDedupeLedgerRows enforces zero duplicates and validates all equations', () => {
  const result = auditAndDedupeLedgerRows([
    {
      id: 'ord_1',
      razorpayPaymentId: 'pay_ABC1',
      taxableAmount: 1000,
      cgstAmount: 90,
      sgstAmount: 90,
      igstAmount: 0,
      amount: 1180,
      basePrice: 1000,
      discountAmount: 0,
    },
    {
      id: 'ord_1', // Duplicate order ID
      razorpayPaymentId: 'pay_ABC1',
      taxableAmount: 1000,
      cgstAmount: 90,
      sgstAmount: 90,
      igstAmount: 0,
      amount: 1180,
      basePrice: 1000,
      discountAmount: 0,
    },
    {
      id: 'ord_2',
      razorpayPaymentId: 'pay_ABC1', // Colliding Razorpay payment ID
      taxableAmount: 1000,
      cgstAmount: 90,
      sgstAmount: 90,
      igstAmount: 0,
      amount: 1180,
      basePrice: 1000,
      discountAmount: 0,
    },
    {
      id: 'course_wp_1',
      razorpayOrderId: 'WP-36514',
      razorpayPaymentId: null,
      taxableAmount: 338.14,
      cgstAmount: 30.43,
      sgstAmount: 30.43,
      igstAmount: 0,
      amount: 399,
      basePrice: 338.14,
      discountAmount: 0,
    },
    {
      id: 'sub-wp-ord-36514', // Legacy WP double-entry telemetry for same WP-36514 order
      razorpayOrderId: 'WP-36514',
      razorpayPaymentId: 'WP-36514',
      taxableAmount: 338.14,
      cgstAmount: 30.43,
      sgstAmount: 30.43,
      igstAmount: 0,
      amount: 399,
      basePrice: 338.14,
      discountAmount: 0,
    },
  ]);

  assert.equal(result.rows.length, 2);
  assert.equal(result.duplicateOrderIdsRemoved, 3);
  assert.deepEqual(result.duplicateGatewayPaymentIds, ['pay_ABC1', 'WP-36514']);
  assert.equal(result.allTaxEquationsBalanced, true);
});

test('isLegacyWpOrderRow cleanly separates closed WordPress archive rows from new live orders', () => {
  assert.equal(
    isLegacyWpOrderRow({ id: 'sub-wp-ord-36514', paymentMethod: 'LEGACY_WP', razorpayOrderId: 'WP-36514' }),
    true
  );
  assert.equal(
    isLegacyWpOrderRow({ id: 'course_wp_1', paymentMethod: 'ADMIN_SYSTEM', razorpayOrderId: 'WP-36514' }),
    true
  );
  assert.equal(
    isLegacyWpOrderRow({ id: 'sub-cmv9j4m2x', paymentMethod: 'RAZORPAY', razorpayOrderId: 'order_ABC', razorpayPaymentId: 'pay_ABC' }),
    false
  );
  assert.equal(
    isLegacyWpOrderRow({ id: 'gift-cmv9j4m2x', paymentMethod: 'ADMIN_SYSTEM', razorpayOrderId: 'REF-123' }),
    false
  );
});
